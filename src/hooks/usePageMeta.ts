import { useEffect } from 'react'

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function setLink(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', rel)
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

export interface PageMeta {
  title: string
  description?: string
  image?: string
  type?: string
  jsonLd?: Record<string, unknown> | null
  noindex?: boolean
}

export function usePageMeta({ title, description, image, type = 'website', jsonLd, noindex }: PageMeta) {
  useEffect(() => {
    document.title = title
    const desc =
      description ??
      'CINEMAX is a cinematic discovery platform for films, television and anime. Browse verified metadata, ratings, cast and curated collections.'
    setMeta('meta[name="description"]', 'name', 'description', desc)
    setMeta('meta[property="og:title"]', 'property', 'og:title', title)
    setMeta('meta[property="og:description"]', 'property', 'og:description', desc)
    setMeta('meta[property="og:type"]', 'property', 'og:type', type)
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', title)
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', desc)
    setMeta('meta[name="robots"]', 'name', 'robots', noindex ? 'noindex,follow' : 'index,follow')

    const base = import.meta.env.BASE_URL
    const site = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/$/, '')
    const abs = (path: string) => (site ? `${site}${path}` : path)
    setLink('canonical', abs(`${window.location.pathname}${window.location.search}`))

    const ogImage = image
      ? image
      : abs(`${base}images/og-cover.svg`)
    setMeta('meta[property="og:image"]', 'property', 'og:image', ogImage)
    setMeta('meta[name="twitter:image"]', 'name', 'twitter:image', ogImage)

    const existing = document.getElementById('page-jsonld')
    if (existing) existing.remove()
    if (jsonLd) {
      const script = document.createElement('script')
      script.type = 'application/ld+json'
      script.id = 'page-jsonld'
      script.textContent = JSON.stringify(jsonLd)
      document.head.appendChild(script)
    }
  }, [title, description, image, type, jsonLd, noindex])
}
