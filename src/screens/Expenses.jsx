// Расходы по статьям за месяц и год; одна статья по месяцам; год целиком.
import { useState } from 'react'
import { getCategory, getExpenseCats, getYear } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { useRoute } from '../app/router.js'
import { useData } from '../hooks/useData.js'
import { dm } from '../lib/time.js'
import { change, rub, rubShort } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { AxisLabels, Bars } from '../components/charts.jsx'
import { Segmented } from '../components/controls.jsx'
import { Card, Icon, Kv, Note, Row, Section } from '../components/ui.jsx'

const ICON = { Продукты: 'cart', Зарплаты: 'users', Аренда: 'home', Свет: 'spark', Вода: 'drop', Ремонт: 'redo', Оборудование: 'box', Хозтовары: 'box', Реклама: 'flag', Прочее: 'dots' }

export default function Expenses() {
  const { parts } = useRoute()
  if (parts[1] === 'year') return <Year />
  return <Cats />
}

function Cats() {
  const { nav } = useApp()
  const [period, setPeriod] = useState('month')
  const c = useData(() => getExpenseCats(period), [period])
  return (
    <Screen title="Расходы по статьям" sub={period === 'month' ? 'с начала месяца' : 'за последние 12 месяцев'}>
      <Segmented value={period} onChange={setPeriod} items={[['month', 'Месяц'], ['year', 'Год']]} />
      {c && (
        <>
          <div className="hero"><span className="k">Всего расходов</span><span className="v">{rub(c.total)}</span><span className="cap"><span>{period === 'month' ? `с ${dm(c.from)}` : `с ${dm(c.from)}.${c.from.slice(0, 4)}`}</span></span></div>
          <Card>{c.rows.map((r) => {
            const ch = change(r.value, r.prev)
            return <Row key={r.cat} icon={ICON[r.cat] || 'wal'} title={r.cat} text={r.prev ? `${ch.same ? 'как раньше' : `${ch.up ? 'больше' : 'меньше'} на ${ch.text}`}` : 'раньше не было'} end={rub(r.value)} onClick={() => nav(`/expense/${encodeURIComponent(r.cat)}`)} />
          })}</Card>
          <Note>Сравниваем с тем же периодом раньше. Нажмите на статью, чтобы увидеть её по месяцам.</Note>
        </>
      )}
    </Screen>
  )
}

export function Expense() {
  const { parts } = useRoute()
  const cat = decodeURIComponent(parts[1] || '')
  const c = useData(() => getCategory(cat), [cat])
  const [bar, setBar] = useState(null)
  if (!c) return <Screen title={cat} />
  const on = bar == null ? c.months.length - 1 : bar
  const avg = Math.round(c.year / 12)
  return (
    <Screen title={cat} sub="расходы по месяцам">
      <Card className="fin">
        <span className="k">{c.months[on][0]}</span>
        <span className="v">{rub(c.months[on][1])}</span>
        <span className="cap2">Нажмите на столбик, чтобы увидеть месяц</span>
        <Bars data={c.months} value={on} onChange={setBar} />
        <AxisLabels data={c.months} value={on} />
      </Card>
      <div className="tri">
        <div className="st"><span className="k">За год</span><span className="v">{rubShort(c.year)}</span></div>
        <div className="st"><span className="k">В месяц</span><span className="v">{rubShort(avg)}</span><span className="s">в среднем</span></div>
        <div className="st"><span className="k">Этот месяц</span><span className="v">{rubShort(c.month)}</span></div>
      </div>
      {c.ops.length > 0 && (
        <>
          <Section title="Записи" count={c.ops.length} />
          <Card>{c.ops.map((o) => <Row key={o.id} title={o.title} text={`${dm(o.date)}.${o.date.slice(0, 4)}${o.by ? `, ${o.by}` : ''}`} end={`−${rub(o.amount)}`} />)}</Card>
        </>
      )}
    </Screen>
  )
}

function Year() {
  const y = useData(getYear)
  const [bar, setBar] = useState(null)
  if (!y) return <Screen title="Год по месяцам" />
  const on = bar == null ? y.length - 1 : bar
  const m = y[on]
  const inc = y.reduce((s, x) => s + x.inc, 0)
  const out = y.reduce((s, x) => s + x.out, 0)
  const data = y.map((x) => [x.label, x.inc - x.out])
  return (
    <Screen title="Год по месяцам" sub="прибыль за 12 месяцев">
      <Card className="fin">
        <span className="k">Прибыль, {m.label}</span>
        <span className="v">{rub(m.inc - m.out)}</span>
        <span className="cap2">выручка {rub(m.inc)}, расходы {rub(m.out)}</span>
        <Bars data={data.map(([l, v]) => [l, Math.max(0, v)])} value={on} onChange={setBar} />
        <AxisLabels data={data} value={on} />
      </Card>
      <Card>
        <Kv k="Выручка за год">{rub(inc)}</Kv>
        <Kv k="Расходы за год">{rub(out)}</Kv>
        <Kv total k="Прибыль за год">{rub(inc - out)}</Kv>
      </Card>
      <Section title="По месяцам" />
      <Card>{y.slice().reverse().map((x) => <Row key={x.ms} title={x.label[0].toUpperCase() + x.label.slice(1)} text={`выручка ${rubShort(x.inc)}, расходы ${rubShort(x.out)}`} end={<span className={x.inc - x.out >= 0 ? 'up' : ''}>{rubShort(x.inc - x.out)}</span>} />)}</Card>
      {inc - out < 0 && <Note icon="alert">За год расходов больше, чем выручки.</Note>}
    </Screen>
  )
}
