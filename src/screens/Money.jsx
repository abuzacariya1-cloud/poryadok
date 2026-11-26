// Финансы: прибыль, выручка, расходы, сверка кассы.
import { useEffect, useState } from 'react'
import { EXPENSE_CATS, INCOME_CATS, addOp, deleteOp, getCash, getFinance, getOps, saveCash } from '../data/index.js'
import { useApp } from '../app/AppContext.jsx'
import { useRoute } from '../app/router.js'
import { useData } from '../hooks/useData.js'
import { change, rub, rubShort } from '../lib/format.js'
import Screen from '../components/Screen.jsx'
import { AreaChart, Donut } from '../components/charts.jsx'
import { Chips, Segmented, Stepper } from '../components/controls.jsx'
import { Big, Card, Icon, Kv, Note, Row, Section } from '../components/ui.jsx'

export default function Money() {
  const { open, run, nav } = useApp()
  const { parts } = useRoute()
  const [period, setPeriod] = useState(0)
  const [bar, setBar] = useState(null)
  const f = useData(() => getFinance(period), [period])
  const ops = useData(() => getOps()) || []
  const cash = useData(getCash)
  useEffect(() => { setBar(null) }, [period])
  useEffect(() => { if (parts[1] === 'cash') open(<CashSheet />) }, [parts[1]])
  const primary = { icon: 'plus', text: 'Записать сумму', onClick: () => open(<OpSheet />) }
  if (!f) return <Screen title="Финансы" primary={primary} />

  const on = bar == null || bar >= f.chart.length ? f.chart.length - 1 : bar
  const ch = change(f.profit, f.prev.profit)
  const rev = change(f.income, f.prev.income)
  const exp = change(f.out, f.prev.out)
  const word = (c, better) => (c.same ? 'как раньше' : `на ${c.text} ${c.up ? 'больше' : 'меньше'}`)
  return (
    <Screen title="Финансы" primary={primary} wide>
      <Segmented value={period} onChange={setPeriod} items={[[0, 'Сегодня'], [1, 'Неделя'], [2, 'Месяц']]} />
      <div className="cols">
        <div className="stack">
          <Card className="fin">
            <span className="k">{f.profit >= 0 ? 'Прибыль' : 'Пока расходов больше'}</span>
            <span className="v">{rub(f.profit)}</span>
            <span className="cap"><span className={`chip ${ch.up ? '' : 'warn'}`}><Icon name={ch.up ? 'up' : 'down'} />{ch.text}</span><span>{f.versus}</span></span>
            <span className="cap2" aria-live="polite">{['Выручка по часам', 'Выручка по дням', 'Выручка с'][period]}: {f.chart[on][0]}, <b>{rub(f.chart[on][1])}</b></span>
            <AreaChart data={f.chart} value={on} onChange={setBar} />
          </Card>
          <div className="tri">
            <div className="st"><span className="k">Выручка</span><span className="v">{rubShort(f.income)}</span><span className={`s ${rev.same ? '' : rev.up ? 'up' : 'dn'}`}>{word(rev)}</span></div>
            <div className="st"><span className="k">Расходы</span><span className="v">{rubShort(f.out)}</span><span className="s">{word(exp)}</span></div>
            <div className="st"><span className="k">Продукты</span><span className="v">{f.food}%</span><span className={`s ${f.food > 35 ? 'dn' : ''}`}>норма до 35%</span></div>
          </div>
          {f.fixedPending && <Note>Зарплаты, аренда, свет и вода добавятся при закрытии дня.</Note>}
        </div>
        <div className="stack">
          <Section title="На что ушло" />
          {f.exp.length ? <Donut data={f.exp} total={f.out} /> : <Card className="pad mut">Расходов пока нет</Card>}
          <Card>
            <Row icon="chart" title="Расходы по статьям" text="свет, ремонт, оборудование: месяц и год" onClick={() => nav('/expenses')} />
            <Row icon="cal" title="Год по месяцам" text="доходы и расходы за 12 месяцев" onClick={() => nav('/expenses/year')} />
          </Card>
          {cash && <Card><Row icon="wal" title="Сверка кассы" text={cash.last ? (cash.last.fact === cash.last.plan ? `сошлось в ${cash.last.time}` : `расхождение ${rub(cash.last.fact - cash.last.plan)}`) : `по кассе ${rub(cash.cash)} наличными`} onClick={() => open(<CashSheet />)} /></Card>}
          {period === 0 && (
            <>
              <Section title="Операции" count={ops.length} />
              <Card>{ops.map((o) => <Row key={o.id} title={o.title} text={`${o.cat}, ${o.time}`} noChevron end={<span className={o.kind === 'in' ? 'up' : ''}>{o.kind === 'in' ? '+' : '−'}{rub(o.amount)}</span>} onClick={() => open(<OpDetail o={o} onDelete={() => run(deleteOp(o.id), 'Операция удалена')} />)} />)}</Card>
            </>
          )}
        </div>
      </div>
    </Screen>
  )
}

const OpDetail = ({ o, onDelete }) => (
  <>
    <div className="shh"><div><h2>{o.title}</h2><p>{o.cat}, {o.time}{o.by ? `, ${o.by}` : ''}</p></div></div>
    <div className="amt">{o.kind === 'in' ? '+' : '−'}{rub(o.amount)}</div>
    <button type="button" className="sec danger" onClick={onDelete}><Icon name="trash" />Удалить</button>
  </>
)

function OpSheet() {
  const { run, byName } = useApp()
  const [kind, setKind] = useState('out')
  const cats = kind === 'out' ? EXPENSE_CATS : INCOME_CATS
  const [cat, setCat] = useState(cats[0])
  const [v, setV] = useState('')
  const key = (k) => setV((s) => (k === '<' ? s.slice(0, -1) : `${s}${k}`.replace(/^0+/, '').slice(0, 7)))
  return (
    <>
      <h2>Записать сумму</h2>
      <Segmented value={kind} onChange={(k) => { setKind(k); setCat(k === 'out' ? EXPENSE_CATS[0] : INCOME_CATS[0]) }} items={[['out', 'Расход'], ['in', 'Доход']]} />
      <div className="amt" aria-live="polite">{rub(Number(v) || 0)}</div>
      <Chips scroll items={cats} value={cat} onChange={setCat} />
      <div className="keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '<'].map((k) => <button key={k} type="button" className="tap" onClick={() => key(k)} aria-label={k === '<' ? 'Стереть' : k}>{k === '<' ? <Icon name="del" /> : k}</button>)}
      </div>
      <Big icon="check" disabled={!Number(v)} onClick={() => run(addOp({ kind, cat, amount: Number(v), by: byName }), `Записано: ${rub(Number(v))}`)}>Записать{Number(v) ? ` ${rub(Number(v))}` : ''}</Big>
    </>
  )
}

function CashSheet() {
  const { run, byName } = useApp()
  const c = useData(getCash)
  const [fact, setFact] = useState(null)
  if (!c) return null
  const f = fact == null ? c.cash : fact
  const d = f - c.cash
  return (
    <>
      <div className="shh"><div><h2>Сверка кассы</h2><p>сколько наличных в ящике</p></div></div>
      <Stepper value={rub(f)} sub={d === 0 ? 'сходится' : d < 0 ? `не хватает ${rub(-d)}` : `лишние ${rub(d)}`} onMinus={() => setFact(Math.max(0, f - 100))} onPlus={() => setFact(f + 100)} />
      <div className="inset"><Kv k="Наличные по кассе">{rub(c.cash)}</Kv><Kv k="По картам">{rub(c.card)}</Kv><Kv total k="Выручка">{rub(c.cash + c.card)}</Kv></div>
      <Big icon="check" onClick={() => run(saveCash(f, byName), 'Касса сверена')}>Подтвердить</Big>
    </>
  )
}
