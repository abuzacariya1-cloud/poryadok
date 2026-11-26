import { useEffect, useRef, useState } from 'react'
import { nowDate, subscribe } from '../data/index.js'

/** Загружает данные и сам обновляет их, когда в базе что-то изменилось */
export function useData(fn, deps = []) {
  const [data, setData] = useState()
  const ref = useRef(fn)
  ref.current = fn
  useEffect(() => {
    let alive = true
    const load = () => ref.current().then((d) => { if (alive) setData(d) })
    load()
    const off = subscribe(load)
    return () => { alive = false; off() }
  }, deps)
  return data
}

/** Текущее время кафе (в демо оно своё) */
export function useNow() {
  const [now, setNow] = useState(nowDate)
  useEffect(() => {
    const tick = () => setNow(nowDate())
    const t = setInterval(tick, 10000)
    const off = subscribe(tick)
    return () => { clearInterval(t); off() }
  }, [])
  return now
}

/** Прокрутили ли страницу: нужна ли компактная шапка */
export function useScrolled(limit = 44) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const f = () => setOn(window.scrollY > limit)
    f()
    window.addEventListener('scroll', f, { passive: true })
    return () => window.removeEventListener('scroll', f)
  }, [limit])
  return on
}
