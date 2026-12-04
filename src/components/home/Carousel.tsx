import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { TitleSummary } from '../../types'
import { TitleCard } from '../title/TitleCard'
import { useLanguage } from '../../context/LanguageContext'
import styles from './Carousel.module.css'

interface CarouselProps {
  items: TitleSummary[]
  ranked?: boolean
}

export function Carousel({ items, ranked = false }: CarouselProps) {
  const { dir } = useLanguage()
  const trackRef = useRef<HTMLDivElement>(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(true)

  const update = useCallback(() => {
    const el = trackRef.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth - 2
    if (dir === 'rtl') {
      setCanPrev(el.scrollLeft < -2)
      setCanNext(el.scrollLeft > -max)
    } else {
      setCanPrev(el.scrollLeft > 2)
      setCanNext(el.scrollLeft < max)
    }
  }, [dir])

  useEffect(() => {
    update()
    const el = trackRef.current
    if (!el) return
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [update])

  const scroll = (direction: 1 | -1) => {
    const el = trackRef.current
    if (!el) return
    const amount = Math.min(el.clientWidth * 0.82, 920)
    const sign = dir === 'rtl' ? -direction : direction
    el.scrollBy({ left: sign * amount, behavior: 'smooth' })
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.track} ref={trackRef}>
        {items.map((item, index) => (
          <div className={styles.item} key={item.id}>
            <TitleCard item={item} rank={ranked ? index + 1 : undefined} />
          </div>
        ))}
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className="icon-btn"
          onClick={() => scroll(-1)}
          disabled={!canPrev}
          aria-label="Previous"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={() => scroll(1)}
          disabled={!canNext}
          aria-label="Next"
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  )
}
