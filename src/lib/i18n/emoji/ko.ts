import type { I18n } from "emoji-picker-element/shared"

export default {
  categoriesLabel: "카테고리",
  emojiUnsupportedMessage: "이 브라우저는 컬러 이모지를 지원하지 않습니다.",
  favoritesLabel: "자주 쓰는 이모지",
  loadingMessage: "불러오는 중",
  networkErrorMessage: "이모지를 불러올 수 없습니다.",
  regionLabel: "이모지 선택기",
  searchDescription:
    "검색 결과가 있으면 위아래 화살표로 고르고 Enter로 선택하세요.",
  searchLabel: "검색",
  searchResultsLabel: "검색 결과",
  skinToneDescription: "펼친 뒤 위아래 화살표로 고르고 Enter로 선택하세요.",
  skinToneLabel: "피부색 선택 (현재 {skinTone})",
  skinTonesLabel: "피부색",
  skinTones: [
    "기본",
    "밝은 피부색",
    "약간 밝은 피부색",
    "중간 피부색",
    "약간 어두운 피부색",
    "어두운 피부색",
  ],
  categories: {
    custom: "사용자 지정",
    "smileys-emotion": "표정과 감정",
    "people-body": "사람과 신체",
    "animals-nature": "동물과 자연",
    "food-drink": "음식과 음료",
    "travel-places": "여행과 장소",
    activities: "활동",
    objects: "사물",
    symbols: "기호",
    flags: "깃발",
  },
} satisfies I18n
