use std::sync::Mutex;

use rusqlite::types::{Value, ValueRef};
use rusqlite::{Connection, params_from_iter};
use serde::Serialize;
use serde_json::{Number, Value as Json};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::error::Result;

#[derive(Default)]
pub struct Calendar(Mutex<Option<Connection>>);

#[derive(Serialize)]
pub struct Rows {
    columns: Vec<String>,
    rows: Vec<Vec<Json>>,
}

fn open(app: &AppHandle) -> Result<Connection> {
    let dir = app.path().home_dir()?.join(".eris");

    std::fs::create_dir_all(&dir)?;

    Ok(Connection::open(dir.join("calendar.db"))?)
}

fn with<T>(
    app: &AppHandle,
    calendar: &Calendar,
    work: impl FnOnce(&Connection) -> rusqlite::Result<T>,
) -> Result<T> {
    let mut slot = calendar.0.lock()?;
    let connection = match &mut *slot {
        Some(connection) => connection,
        empty => empty.insert(open(app)?),
    };

    Ok(work(connection)?)
}

fn bind(value: Json) -> Value {
    match value {
        Json::Null => Value::Null,
        Json::Bool(b) => Value::Integer(b.into()),
        Json::Number(n) => n
            .as_i64()
            .map(Value::Integer)
            .unwrap_or_else(|| Value::Real(n.as_f64().unwrap_or(f64::NAN))),
        Json::String(s) => Value::Text(s),
        other => Value::Text(other.to_string()),
    }
}

fn unbind(value: ValueRef) -> Json {
    match value {
        ValueRef::Null => Json::Null,
        ValueRef::Integer(i) => i.into(),
        ValueRef::Real(r) => Number::from_f64(r).map_or(Json::Null, Json::Number),
        ValueRef::Text(s) => Json::String(String::from_utf8_lossy(s).into_owned()),
        ValueRef::Blob(b) => b.into(),
    }
}

#[tauri::command(async)]
pub fn calendar_query(
    app: AppHandle,
    calendar: State<'_, Calendar>,
    sql: String,
    params: Vec<Json>,
) -> Result<Rows> {
    with(&app, &calendar, |db| {
        let mut statement = db.prepare_cached(&sql)?;
        let columns = statement.column_names().map(String::from).collect();
        let count = statement.column_count();
        let rows = statement
            .query_map(params_from_iter(params.into_iter().map(bind)), |row| {
                (0..count)
                    .map(|i| row.get_ref(i).map(unbind))
                    .collect::<rusqlite::Result<Vec<_>>>()
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;

        Ok(Rows { columns, rows })
    })
}

#[tauri::command(async)]
pub fn calendar_execute(
    app: AppHandle,
    calendar: State<'_, Calendar>,
    sql: String,
    params: Vec<Json>,
) -> Result<usize> {
    let changes = with(&app, &calendar, |db| {
        db.prepare_cached(&sql)?
            .execute(params_from_iter(params.into_iter().map(bind)))
    })?;

    app.emit("calendar-changed", ())?;

    Ok(changes)
}
