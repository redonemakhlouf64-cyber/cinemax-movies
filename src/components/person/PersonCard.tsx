import { Link } from 'react-router-dom'
import type { PersonIndexEntry } from '../../types'
import { useLanguage } from '../../context/LanguageContext'
import { SmartImage } from '../ui/SmartImage'
import styles from './PersonCard.module.css'

export function PersonCard({ person }: { person: PersonIndexEntry }) {
  const { t } = useLanguage()
  return (
    <article className={styles.card}>
      <Link to={`/person/${person.id}`} className={styles.link}>
        <span className={styles.frame}>
          <SmartImage
            src={person.img}
            alt={`${person.name} portrait`}
            ratio="1 / 1"
            fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
            sizes="(max-width: 600px) 40vw, 200px"
            tmdbWidths={false}
          />
        </span>
        <span className={styles.name}>{person.name}</span>
        <span className={styles.meta}>
          {person.dept ?? t('common.people')} · {person.count} {t('details.roles')}
        </span>
      </Link>
    </article>
  )
}
