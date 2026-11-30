use ghostty_vt::render::{CellIterator, CursorVisualStyle, Dirty, RowIterator};
use ghostty_vt::screen::CellWide;
use ghostty_vt::style::{RgbColor, Style, Underline};
use ghostty_vt::{RenderState, Terminal};
use serde::Serialize;

const BOLD: u8 = 1;
const ITALIC: u8 = 1 << 1;
const FAINT: u8 = 1 << 2;
const STRIKE: u8 = 1 << 3;
const OVERLINE: u8 = 1 << 4;
const UNDERLINE_SHIFT: u8 = 5;

#[derive(Serialize, PartialEq)]
pub struct Run {
    x: u16,
    w: u8,
    n: u16,
    t: String,
    fg: u32,
    bg: Option<u32>,
    f: u8,
}

#[derive(Serialize)]
pub struct Line {
    y: u16,
    runs: Vec<Run>,
}

#[derive(Serialize, PartialEq, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub enum Shape {
    Block,
    Bar,
    Underline,
    Hollow,
}

#[derive(Serialize, PartialEq, Clone)]
pub struct Cursor {
    x: u16,
    y: u16,
    shape: Shape,
    blink: bool,
    wide: bool,
    text: String,
}

#[derive(Serialize)]
pub struct Frame {
    cols: u16,
    rows: u16,
    full: bool,
    lines: Vec<Line>,
    cursor: Option<Cursor>,
    fg: u32,
    bg: u32,
    title: String,
    selected: bool,
    mouse: bool,
    alternate: bool,
    clipboard: Option<String>,
}

#[derive(Clone, Copy)]
pub struct Selection {
    pub fg: u32,
    pub bg: u32,
}

pub fn rgb(color: RgbColor) -> u32 {
    (u32::from(color.r) << 16) | (u32::from(color.g) << 8) | u32::from(color.b)
}

pub fn color(value: u32) -> RgbColor {
    let [_, r, g, b] = value.to_be_bytes();

    RgbColor { r, g, b }
}

fn flags(style: &Style) -> u8 {
    let underline = match style.underline {
        Underline::None => 0,
        Underline::Double => 2,
        Underline::Curly => 3,
        Underline::Dotted => 4,
        Underline::Dashed => 5,
        _ => 1,
    };

    [
        (style.bold, BOLD),
        (style.italic, ITALIC),
        (style.faint, FAINT),
        (style.strikethrough, STRIKE),
        (style.overline, OVERLINE),
    ]
    .iter()
    .filter(|(on, _)| *on)
    .fold(underline << UNDERLINE_SHIFT, |all, (_, bit)| all | bit)
}

pub struct Builder {
    render: RenderState,
    rows: RowIterator,
    cells: CellIterator,
    scratch: String,
    cursor: Option<Cursor>,
    selected: bool,
}

pub struct Extra {
    pub title: String,
    pub mouse: bool,
    pub alternate: bool,
    pub clipboard: Option<String>,
    pub selection: Selection,
}

impl Builder {
    pub fn new() -> ghostty_vt::error::Result<Self> {
        Ok(Self {
            render: RenderState::new()?,
            rows: RowIterator::new()?,
            cells: CellIterator::new()?,
            scratch: String::new(),
            cursor: None,
            selected: false,
        })
    }

    pub fn build(
        &mut self,
        terminal: &Terminal,
        force: bool,
        extra: Extra,
    ) -> ghostty_vt::error::Result<Option<Frame>> {
        let snapshot = self.render.update(terminal)?;
        let dirty = snapshot.dirty()?;
        let colors = snapshot.colors()?;
        let fg = rgb(colors.foreground);
        let bg = rgb(colors.background);
        let raw = snapshot.cursor()?;
        let full = force || dirty == Dirty::Full;
        let mut lines = Vec::new();
        let mut selected = false;
        let mut rows = self.rows.update(&snapshot)?;
        let mut y = 0u16;
        let mut cursor_text = String::new();
        let mut cursor_wide = false;
        let cursor_at = raw.viewport.filter(|_| raw.visible);

        while let Some(row) = rows.next() {
            let changed = full || row.dirty()?;
            let has_selection = row.selection()?.is_some();

            selected |= has_selection;

            if changed {
                let mut runs: Vec<Run> = Vec::new();
                let mut cells = self.cells.update(row)?;
                let mut x = 0u16;

                while let Some(cell) = cells.next() {
                    let column = x;

                    x += 1;

                    let wide = cell.raw_cell()?.wide()?;

                    if matches!(wide, CellWide::SpacerTail | CellWide::SpacerHead) {
                        continue;
                    }

                    let width = if wide == CellWide::Wide { 2 } else { 1 };
                    let style = cell.style()?;

                    self.scratch.clear();
                    cell.graphemes_utf8(&mut self.scratch)?;

                    if self.scratch.is_empty() {
                        self.scratch.push(' ');
                    }

                    let mut front = cell.fg_color()?.map_or(fg, rgb);
                    let mut back = cell.bg_color()?.map(rgb);

                    if style.inverse {
                        let swapped = back.unwrap_or(bg);

                        back = Some(front);
                        front = swapped;
                    }

                    if has_selection && cell.is_selected()? {
                        front = extra.selection.fg;
                        back = Some(extra.selection.bg);
                    }

                    if style.invisible {
                        front = back.unwrap_or(bg);
                    }

                    if cursor_at.is_some_and(|at| at.x == column && at.y == y) {
                        cursor_text.clone_from(&self.scratch);
                        cursor_wide = width == 2;
                    }

                    let bits = flags(&style);
                    let cluster = self.scratch.chars().count() > 1;
                    let joins = runs.last().is_some_and(|run| {
                        run.fg == front
                            && run.bg == back
                            && run.f == bits
                            && run.w == width
                            && !cluster
                            && run.t.chars().count() == usize::from(run.n)
                            && run.x + u16::from(run.w) * run.n == column
                    });

                    match runs.last_mut().filter(|_| joins) {
                        Some(run) => {
                            run.t.push_str(&self.scratch);
                            run.n += 1;
                        }
                        None => runs.push(Run {
                            x: column,
                            w: width,
                            n: 1,
                            t: self.scratch.clone(),
                            fg: front,
                            bg: back,
                            f: bits,
                        }),
                    }
                }

                lines.push(Line { y, runs });
            } else if cursor_at.is_some_and(|at| at.y == y) {
                let mut cells = self.cells.update(row)?;

                if let Some(at) = cursor_at {
                    cells.select(at.x)?;
                    self.scratch.clear();
                    cells.graphemes_utf8(&mut self.scratch)?;
                    cursor_text.clone_from(&self.scratch);
                    cursor_wide = cells.raw_cell()?.wide()? == CellWide::Wide;
                }
            }

            y += 1;
        }

        let cursor = cursor_at.map(|at| Cursor {
            x: at.x,
            y: at.y,
            shape: match raw.visual_style {
                CursorVisualStyle::Bar => Shape::Bar,
                CursorVisualStyle::Underline => Shape::Underline,
                CursorVisualStyle::BlockHollow => Shape::Hollow,
                _ => Shape::Block,
            },
            blink: raw.blinking,
            wide: cursor_wide,
            text: cursor_text,
        });

        snapshot.clean()?;

        let moved = cursor != self.cursor || selected != self.selected;

        if lines.is_empty() && !moved && extra.clipboard.is_none() && !force {
            return Ok(None);
        }

        self.cursor.clone_from(&cursor);
        self.selected = selected;

        Ok(Some(Frame {
            cols: terminal.cols()?,
            rows: terminal.rows()?,
            full,
            lines,
            cursor,
            fg,
            bg,
            title: extra.title,
            selected,
            mouse: extra.mouse,
            alternate: extra.alternate,
            clipboard: extra.clipboard,
        }))
    }
}
