import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../../context/LanguageContext'
import styles from './SectionHeader.module.css'

interface SectionHeaderProps {
  eyebrowKey: string
  titleKey: string
  viewAllTo?: string
  viewAllKey?: string
}

export function SectionHeader({ eyebrowKey, titleKey, viewAllTo, viewAllKey = 'section.viewAll' }: SectionHeaderProps) {
  const { t } = useLanguage()
  return (
    <header className={styles.header}>
      <div className={styles.text}>
        <span className="eyebrow">{t(eyebrowKey)}</span>
        <h2 className={styles.title}>{t(titleKey)}</h2>
      </div>
      {viewAllTo ? (
        <Link to={viewAllTo} className={styles.viewAll}>
          {t(viewAllKey)}
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      ) : null}
    </header>
  )
}
