import type { ReactNode } from 'react'
import styles from './MovieGrid.module.css'

export function MovieGrid({ children, columns = 6 }: { children: ReactNode; columns?: 5 | 6 }) {
  return <div className={`${styles.grid} ${columns === 5 ? styles.five : ''}`}>{children}</div>
}
