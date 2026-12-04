import { Link } from 'react-router-dom'
import type { PersonIndexEntry } from '../../types'
import { useLanguage } from '../../context/LanguageContext'
import { SmartImage } from '../ui/SmartImage'
import styles from './PeopleStrip.module.css'

export function PeopleStrip({ people }: { people: PersonIndexEntry[] }) {
  const { t } = useLanguage()
  return (
    <div className={styles.strip}>
      {people.slice(0, 8).map((person) => (
        <Link key={person.id} to={`/person/${person.id}`} className={styles.person}>
          <span className={styles.portrait}>
            <SmartImage
              src={person.img}
              alt={`${person.name} portrait`}
              ratio="1 / 1"
              fallback={`${import.meta.env.BASE_URL}images/avatar-placeholder.svg`}
              tmdbWidths={false}
            />
          </span>
          <span className={styles.name}>{person.name}</span>
          <span className={styles.meta}>
            {person.count} {t('details.roles')}
          </span>
        </Link>
      ))}
    </div>
  )
}
