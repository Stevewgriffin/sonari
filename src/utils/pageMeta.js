import { useEffect } from 'react'

/** Title, description and whether search engines may list the page. */
export function usePageMeta(title, description, index = true) {
  useEffect(() => {
    document.title = title
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    if (index) return
    const robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    document.head.append(robots)
    return () => robots.remove()
  }, [title, description, index])
}
