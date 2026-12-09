import { useEffect, useRef, useState } from 'react'
import type { ImgHTMLAttributes } from 'react'

interface SmartImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> {
  src?: string
  fallback?: string
  sizes?: string
  ratio?: string
  tmdbWidths?: boolean
  retainPrevious?: boolean
}

export function SmartImage({
  src,
  fallback = `${import.meta.env.BASE_URL}images/poster-placeholder.svg`,
  alt,
  className,
  sizes,
  ratio,
  tmdbWidths = true,
  loading = 'lazy',
  retainPrevious = false,
  ...rest
}: SmartImageProps) {
  const [failed, setFailed] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const imageRef = useRef<HTMLImageElement>(null)
  const resolved = !src || failed ? fallback : src
  const isTmdb = resolved.includes('image.tmdb.org/t/p/')
  const srcSet =
    tmdbWidths && isTmdb && src
      ? src
          .replace('/w500/', '/w342/')
          .concat(` 1x, ${src} 2x`)
      : undefined

  useEffect(() => {
    if (!retainPrevious) setLoaded(false)
    setFailed(false)
  }, [src, retainPrevious])

  useEffect(() => {
    const image = imageRef.current
    if (!image || loaded) return
    let frame = 0
    let attempts = 0
    const inspect = () => {
      if (image.naturalWidth > 0) {
        setLoaded(true)
        return
      }
      attempts += 1
      if (attempts < 120) frame = window.requestAnimationFrame(inspect)
    }
    inspect()
    return () => window.cancelAnimationFrame(frame)
  }, [src, loaded])

  return (
    <span className="smart-image" style={ratio ? { aspectRatio: ratio } : undefined}>
      <img
        {...rest}
        ref={imageRef}
        src={resolved}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt ?? ''}
        loading={loading}
        decoding="async"
        className={[className, loaded ? 'is-loaded' : ''].filter(Boolean).join(' ')}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        style={{ ...rest.style, opacity: loaded || resolved === fallback ? 1 : 0 }}
      />
    </span>
  )
}
