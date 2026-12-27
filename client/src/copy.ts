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
  title: 'SodaRoom',
  nameLabel: 'Имя',
  namePlaceholder: 'Как вас называть',
  enter: 'Войти',
  nameError: 'Введите имя до 24 символов',
  chatPlaceholder: 'Сообщение',
  send: 'Отправить',
  shelfTitle: 'Книжная полка',
  emptyShelf: 'На этой полке пока нет книг',
  newBook: 'Новая книга',
  read: 'Читать',
  sign: 'Подписать',
  close: 'Закрыть',
  bookTitle: 'Название',
  bookBody: 'Текст в Markdown',
  preview: 'Просмотр',
  locked: 'После подписания книгу нельзя править',
  tooFar: 'Подойдите ближе к полке',
  shelfPrompt: (count: number) => `F — посмотреть · ${bookCountLabel(count)}`,
  untitled: 'Нельзя создать безымянную книгу',
  hint: 'WASD или клик — идти, Enter — чат, F — полка или закрыть',
} as const
