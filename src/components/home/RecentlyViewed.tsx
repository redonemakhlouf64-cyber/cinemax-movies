import { useAsync } from '../../hooks/useAsync'
import { getTitle } from '../../services/data'
import type { MediaTitle } from '../../types'
import { usePlayback } from '../../context/PlaybackContext'
import { TitleCard } from '../title/TitleCard'
import styles from './RecentlyViewed.module.css'

export function RecentlyViewed() {
  const { recentlyViewed } = usePlayback()
  const idsKey = recentlyViewed.slice(0, 12).join(',')
  const { data } = useAsync(async () => {
    if (!idsKey) return [] as MediaTitle[]
    const items = await Promise.all(
      idsKey.split(',').map((id) => getTitle(id).catch(() => null)),
    )
    return items.filter((item): item is MediaTitle => Boolean(item))
  }, [idsKey])

  if (!data?.length) return null
  return (
    <div className={styles.row}>
      {data.map((item) => (
        <div key={item.id} className={styles.item}>
          <TitleCard item={item} size="compact" />
        </div>
      ))}
    </div>
  )
}
