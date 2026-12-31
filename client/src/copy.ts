const bookCountLabel = (count: number) => {
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 === 1 && mod100 !== 11) {
    return `${count} книга`
  }
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} книги`
  }
  return `${count} книг`
}

export const copy = {
  title: 'Soda Room',
  nameLabel: 'Имя',
  namePlaceholder: 'Как вас называть',
  enter: 'Войти',
  nameError: 'Введите имя до 24 символов',
  chatPlaceholder: 'Сообщение',
  send: 'Отправить',
  shelfTitle: 'Книжная полка',
  emptyShelf: 'на этой полке нет книг, которые ты можешь прочитать',
  read: 'Читать',
  sign: 'Подписать',
  bookTitle: 'Название',
  bookBody: 'Текст в Markdown',
  locked: 'После подписания книгу нельзя править',
  tooFar: 'Подойдите ближе к полке',
  shelfPrompt: (count: number) => `F — посмотреть · N — книга · ${bookCountLabel(count)}`,
  shelfCount: (count: number) => bookCountLabel(count),
  shelfActionView: 'Смотреть',
  shelfActionNew: 'Книга',
  shelfActionViewLabel: 'Посмотреть книги на полке',
  shelfActionNewLabel: 'Книга — создать новую книгу',
  untitled: 'Нельзя создать безымянную книгу',
  hint: 'WASD или клик — идти, Enter — чат, F — полка или закрыть, N — новая книга',
} as const
