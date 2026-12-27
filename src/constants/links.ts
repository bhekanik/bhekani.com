interface Link {
  id: string
  label: string
  href: string
}

interface Group {
  id: string
  title: string
  description?: string
  style?: "ticket"
  links: Link[]
}

export const links: (Link | Group)[] = [
  {
    id: "worthyourtime",
    title: "Worth Your Time",
    description: "Picking a holiday film? You get “skip”. Your mum gets “watch tonight” for the same film. Worth Your Time tells you why.",
    style: "ticket",
    links: [
      { id: "web", label: "Try it free on the web", href: "https://worthyourtime.xyz" },
      { id: "iphone", label: "Get it for iPhone", href: "https://apps.apple.com/app/id6757996208" },
      { id: "android", label: "Get it for Android", href: "https://play.google.com/store/apps/details?id=xyz.worthyourtime.app" },
    ],
  },
  { id: "newsletter", label: "Subscribe to my newsletter", href: "https://justreflections.bhekani.com/" },
  { id: "projects", label: "What I’m building", href: "/projects/" },
  { id: "posts", label: "Read my writing", href: "/posts/" },
  { id: "books", label: "My bookshelf", href: "/books/" },
]
