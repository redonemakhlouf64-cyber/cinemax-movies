import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bookmark, ChevronDown, Globe, LogIn, LogOut, Menu, Search, User, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'
import { useSearch } from '../../context/SearchContext'
import { useWatchlist } from '../../context/WatchlistContext'
import { genreLabel } from '../../i18n'
import { getManifest } from '../../services/data'
import type { GenreInfo } from '../../types'
import styles from './Navbar.module.css'


function isLinkActive(to: string, location: { pathname: string; search: string }): boolean {
  const [path, query = ''] = to.split('?')
  if (location.pathname !== path) return false
  if (!query) return true
  const target = new URLSearchParams(query)
  const current = new URLSearchParams(location.search)
  if (path === '/browse') {
    if (target.get('sort') === 'rating') return current.get('sort') === 'rating'
    if (target.get('sort') === 'popular') {
      return !current.get('type') && !current.get('genre') && current.get('sort') !== 'rating'
    }
    return [...target.entries()].every(([key, value]) => current.get(key) === value)
  }
  return true
}

const navLinks = [
  { to: '/', key: 'nav.home', end: true },
  { to: '/browse?sort=popular', key: 'nav.discover' },
  { to: '/browse?type=movie', key: 'nav.movies' },
  { to: '/browse?type=series', key: 'nav.tv' },
  { to: '/browse?type=anime', key: 'nav.anime' },
  { to: '/browse?genre=Animation', key: 'nav.animation' },
  { to: '/browse?genre=Documentary', key: 'nav.documentaries' },
  { to: '/people', key: 'nav.people' },
  { to: '/browse?sort=rating', key: 'nav.topRated' },
]

export function Navbar() {
  const { t, lang, toggleLang } = useLanguage()
  const { openSearch } = useSearch()
  const { items: watchlist } = useWatchlist()
  const { user, signOut, configured } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [scrolled, setScrolled] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [genresOpen, setGenresOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [genres, setGenres] = useState<GenreInfo[]>([])
  const genresRef = useRef<HTMLDivElement>(null)
  const accountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
    setGenresOpen(false)
    setAccountOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    getManifest()
      .then((manifest) => setGenres(manifest.genres.slice(0, 21)))
      .catch(() => setGenres([]))
  }, [])

  useEffect(() => {
    if (!genresOpen && !accountOpen) return
    const handle = (event: MouseEvent) => {
      const target = event.target as Node
      if (genresRef.current && !genresRef.current.contains(target)) setGenresOpen(false)
      if (accountRef.current && !accountRef.current.contains(target)) setAccountOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setGenresOpen(false)
        setAccountOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', handle)
      document.removeEventListener('keydown', escape)
    }
  }, [genresOpen, accountOpen])

  useEffect(() => {
    document.body.style.overflow = mobileOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [mobileOpen])

  const handleSignOut = async () => {
    setAccountOpen(false)
    setMobileOpen(false)
    await signOut()
    navigate('/', { replace: true })
  }

  return (
    <>
      <a href="#main" className="skip-link">
        {t('skip.content')}
      </a>
      <header className={`${styles.header} ${scrolled || mobileOpen ? styles.solid : ''}`}>
        <div className={`container ${styles.top}`}>
          <Link to="/" className={styles.logo} aria-label="CINEMAX — home">
            <span className={styles.wordmark}>CINEMAX</span>
            <span className={styles.logoRule} aria-hidden="true" />
            <span className={styles.logoSub}>Catalogue</span>
          </Link>

          <button type="button" className={styles.searchBar} onClick={openSearch} aria-label={t('nav.openSearch')}>
            <Search size={16} aria-hidden="true" />
            <span>{t('nav.searchPlaceholder')}</span>
            <kbd aria-hidden="true">/</kbd>
          </button>

          <div className={styles.actions}>
            <Link to="/watchlist" className={styles.iconAction} aria-label={`${t('nav.watchlist')} (${watchlist.length})`}>
              <Bookmark size={17} aria-hidden="true" />
              {watchlist.length ? <span className={styles.badge}>{watchlist.length}</span> : null}
            </Link>
            <div className={styles.accountWrap} ref={accountRef}>
              <button
                type="button"
                className={`${styles.iconAction} ${user ? styles.accountActive : ''}`}
                onClick={() => setAccountOpen((value) => !value)}
                aria-expanded={accountOpen}
                aria-haspopup="true"
                data-testid="account-menu"
                aria-label={user ? `${t('nav.account')} — ${user.name ?? user.email ?? ''}` : t('auth.signInTitle')}
              >
                {user?.avatarUrl ? (
                  <img className={styles.avatarImg} src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
                ) : (
                  <User size={17} aria-hidden="true" />
                )}
              </button>
              {accountOpen ? (
                <div className={styles.accountMenu} role="menu">
                  {user ? (
                    <>
                      <div className={styles.accountHead}>
                        <span>{user.name ?? user.email ?? t('account.title')}</span>
                        <small>{user.email ?? t('account.signedIn')}</small>
                      </div>
                      <Link to="/account" role="menuitem" onClick={() => setAccountOpen(false)}>
                        <User size={14} aria-hidden="true" /> {t('account.title')}
                      </Link>
                      <Link to="/watchlist" role="menuitem" onClick={() => setAccountOpen(false)}>
                        <Bookmark size={14} aria-hidden="true" /> {t('nav.watchlist')}
                        <span className={styles.menuCount}>{watchlist.length}</span>
                      </Link>
                      <button type="button" role="menuitem" onClick={toggleLang}>
                        <Globe size={14} aria-hidden="true" /> {lang === 'en' ? 'العربية' : 'English'}
                      </button>
                      <button type="button" role="menuitem" onClick={handleSignOut}>
                        <LogOut size={14} aria-hidden="true" /> {t('account.signOut')}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className={styles.accountHead}>
                        <span>{t('auth.signInTitle')}</span>
                        <small>{t('auth.menuHint')}</small>
                      </div>
                      <Link to="/login" role="menuitem" onClick={() => setAccountOpen(false)}>
                        <LogIn size={14} aria-hidden="true" />{' '}
                        {configured ? t('auth.continueGoogle') : t('auth.setupTitle')}
                      </Link>
                      <Link to="/watchlist" role="menuitem" onClick={() => setAccountOpen(false)}>
                        <Bookmark size={14} aria-hidden="true" /> {t('nav.watchlist')}
                        <span className={styles.menuCount}>{watchlist.length}</span>
                      </Link>
                      <button type="button" role="menuitem" onClick={toggleLang}>
                        <Globe size={14} aria-hidden="true" /> {lang === 'en' ? 'العربية' : 'English'}
                      </button>
                    </>
                  )}
                </div>
              ) : null}
            </div>
            <button type="button" className={styles.langBtn} onClick={toggleLang} aria-label={t('nav.switchLang')}>
              <Globe size={15} aria-hidden="true" />
              <span>{lang === 'en' ? 'AR' : 'EN'}</span>
            </button>
            <button
              type="button"
              className={styles.menuBtn}
              onClick={() => setMobileOpen((value) => !value)}
              aria-expanded={mobileOpen}
              aria-label={mobileOpen ? t('nav.close') : t('nav.menu')}
            >
              {mobileOpen ? <X size={21} /> : <Menu size={21} />}
            </button>
          </div>
        </div>

        <div className={styles.navRow}>
          <nav className={`container ${styles.navInner}`} aria-label="Primary">
            {navLinks.map((link) => {
              const active = isLinkActive(link.to, location)
              return (
                <Link
                  key={link.key}
                  to={link.to}
                  className={`${styles.navLink} ${active ? styles.active : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  {t(link.key)}
                </Link>
              )
            })}
            <div className={styles.genresWrap} ref={genresRef}>
              <button
                type="button"
                className={`${styles.navLink} ${styles.genresButton} ${genresOpen ? styles.active : ''}`}
                onClick={() => setGenresOpen((value) => !value)}
                aria-expanded={genresOpen}
                aria-haspopup="true"
              >
                {t('nav.genres')}
                <ChevronDown size={13} className={genresOpen ? styles.chevronOpen : ''} aria-hidden="true" />
              </button>
              {genresOpen ? (
                <div className={styles.mega} role="menu">
                  <p className={styles.megaLabel}>{t('nav.browseGenres')}</p>
                  <div className={styles.megaGrid}>
                    {genres.map((genre) => (
                      <Link
                        key={genre.name}
                        to={`/browse?genre=${encodeURIComponent(genre.name)}`}
                        className={styles.genreLink}
                        role="menuitem"
                      >
                        <span>{genreLabel(genre.name, lang)}</span>
                        <span className={styles.genreCount}>{genre.count}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </nav>
        </div>
      </header>

      {mobileOpen ? (
        <div className={styles.mobilePanel} role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <button type="button" className={styles.mobileSearch} onClick={() => { setMobileOpen(false); openSearch() }}>
            <Search size={17} aria-hidden="true" />
            {t('nav.search.short')}
          </button>
          <nav className={styles.mobileNav} aria-label="Mobile">
            {[
              ...navLinks,
              { to: '/watchlist', key: 'nav.watchlist' },
              user ? { to: '/account', key: 'nav.account' } : { to: '/login', key: 'auth.signInTitle' },
            ].map((link) => (
              <Link
                key={link.key}
                to={link.to}
                className={styles.mobileLink}
                aria-current={isLinkActive(link.to, location) ? 'page' : undefined}
              >
                {t(link.key)}
                {link.key === 'nav.watchlist' && watchlist.length ? <span className={styles.mobileCount}>{watchlist.length}</span> : null}
              </Link>
            ))}
          </nav>
          <div className={styles.mobileGenres}>
            <p className="eyebrow">{t('nav.browseGenres')}</p>
            <div className={styles.mobileGenreList}>
              {genres.slice(0, 14).map((genre) => (
                <Link key={genre.name} to={`/browse?genre=${encodeURIComponent(genre.name)}`} className="pill">
                  {genreLabel(genre.name, lang)}
                </Link>
              ))}
            </div>
          </div>
          <div className={styles.mobileFoot}>
            <button type="button" className="btn btn--quiet" onClick={toggleLang}>
              <Globe size={15} aria-hidden="true" />
              {lang === 'en' ? 'العربية' : 'English'}
            </button>
            {user ? (
              <button type="button" className="btn btn--quiet" onClick={handleSignOut}>
                <LogOut size={15} aria-hidden="true" />
                {t('account.signOut')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  )
}
