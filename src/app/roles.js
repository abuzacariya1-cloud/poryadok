// Кто что видит. Одно приложение, экраны зависят от роли.

export const ROLES = {
  owner: { title: 'Владелец', person: 'Анна Морозова', empId: null, icon: 'star', hint: 'видит всё' },
  manager: { title: 'Управляющий', person: 'Ольга Лебедева', empId: 'e1', icon: 'users', hint: 'задачи, люди, склад' },
  cook: { title: 'Повар', person: 'Сергей Дорохов', empId: 'e3', icon: 'meal', hint: 'закупка, стоп-лист, чек-лист' },
  waiter: { title: 'Официант', person: 'Кирилл Громов', empId: 'e7', icon: 'book', hint: 'смена, задачи, стоп-лист' },
}

export const TABS = {
  owner: [['/home', 'Главная', 'home'], ['/tasks', 'Задачи', 'list'], ['/money', 'Финансы', 'chart'], ['/more', 'Ещё', 'dots']],
  manager: [['/home', 'Главная', 'home'], ['/tasks', 'Задачи', 'list'], ['/stock', 'Мой склад', 'box'], ['/more', 'Ещё', 'dots']],
  cook: [['/shift', 'Смена', 'clock'], ['/buy', 'Закупка', 'cart'], ['/stop', 'Стоп-лист', 'stop'], ['/check', 'Чек-лист', 'list']],
  waiter: [['/shift', 'Смена', 'clock'], ['/check', 'Задачи', 'list'], ['/stop', 'Стоп-лист', 'stop']],
}

/** Все разделы: для меню «Ещё», боковой панели на компьютере и поиска */
const ALL_GROUPS = [
  ['Сегодня', [
    ['/banquets', 'Банкеты', 'cal', 'сегодня, неделя, месяц, год'],
    ['/sell', 'Продать срочно', 'flag', 'видят повара и официанты'],
    ['/todos', 'Дела руководства', 'check', 'купить, починить, недостатки'],
  ]],
  ['Люди', [
    ['/staff', 'Сотрудники', 'users', 'кто на работе, обед, график'],
    ['/staff/pay', 'Зарплата и премии', 'wal', 'по отработанным сменам', 'owner'],
    ['/staff/pay', 'Премии и баллы', 'star', 'похвала и снижение', 'manager'],
    ['/stations', 'Цеха', 'users', 'задачи и замечания цехам'],
    ['/rules', 'Правила кафе', 'book', 'что нельзя и что обязательно'],
  ]],
  ['Кухня и склад', [
    ['/stock', 'Мой склад', 'box', 'остатки, приход, пересчёт'],
    ['/stock/buy', 'Закупка', 'cart', 'заявки по поставщикам'],
    ['/stock/stop', 'Стоп-лист', 'stop', 'чего нет в меню'],
    ['/menu', 'Меню кафе', 'book', 'блюда и доступность'],
    ['/suppliers', 'Поставщики', 'truck', 'дни заказа'],
  ]],
  ['Контроль', [
    ['/expenses', 'Расходы по статьям', 'chart', 'свет, ремонт, оборудование', 'owner'],
    ['/handover', 'Передача смены', 'swap', 'что сделано и нет'],
    ['/tasks/journal', 'Журналы проверок', 'temp', 'температура, сроки'],
    ['/reports', 'Отчёты', 'chart', 'за 30 дней'],
  ]],
  ['Настройки', [
    ['/admin', 'Управление', 'edit', 'сотрудники, блюда, тексты, правила'],
    ['/profile', 'Профиль и демо', 'user', 'тема, время, сброс'],
  ]],
]

/** Разделы для роли: строки с пометкой роли видит только она */
export const groupsFor = (role) => ALL_GROUPS.map(([t, rows]) => [t, rows.filter((r) => !r[4] || r[4] === role)])
export const GROUPS = groupsFor('owner')

const STAFF = ['shift', 'buy', 'request', 'stop', 'check', 'notes', 'profile', 'handover', 'banquet', 'sell', 'rules']
const ALLOWED = {
  owner: null, // всё
  manager: ['home', 'attention', 'tasks', 'template', 'inspector', 'stock', 'product', 'count', 'forgot', 'request', 'staff', 'emp', 'points', 'more', 'notes', 'profile', 'handover', 'reports', 'losses', 'discipline', 'menu', 'suppliers', 'stop',
    'banquets', 'banquet', 'banquet-edit', 'sell', 'todos', 'stations', 'station', 'rules', 'admin'],
  cook: [...STAFF],
  waiter: STAFF.filter((s) => !['buy', 'request'].includes(s)),
}

export const isBoss = (role) => role === 'owner' || role === 'manager'
export const home = (role) => TABS[role][0][0]
export const allowed = (role, screen) => !ALLOWED[role] || ALLOWED[role].includes(screen)
