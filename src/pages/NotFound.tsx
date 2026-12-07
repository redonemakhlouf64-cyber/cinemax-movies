import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { usePageMeta } from '../hooks/usePageMeta'
import styles from './NotFound.module.css'

export default function NotFound() {
  const { t } = useLanguage()
  usePageMeta({ title: `404 — CINEMAX`, noindex: true })
  return (
    <div className={`page ${styles.page}`}>
      <div className="container">
        <span className="eyebrow">{t('notfound.eyebrow')}</span>
        <h1>{t('notfound.title')}</h1>
        <p>{t('notfound.body')}</p>
        <Link to="/" className="btn btn--primary">
          {t('notfound.cta')}
        </Link>
      </div>
    </div>
  )
}
