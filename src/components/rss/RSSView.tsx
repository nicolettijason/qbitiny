import { useState } from 'react'
import { Plus, Trash2, ExternalLink, Rss } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogTrigger 
} from '@/components/ui/dialog'
import { useRSSFeeds, useAddRSSFeed, useRemoveRSSFeed, useMarkRSSAsRead } from '@/hooks/useApi'
import { toast } from '@/hooks/use-toast'
import { useTranslation } from "@/i18n";
import { activateOnKey } from "@/helpers";

export function RSSView() {
  const { t } = useTranslation()
  const [selectedFeed, setSelectedFeed] = useState<string | null>(null)
  const [newFeedUrl, setNewFeedUrl] = useState('')
  
  // Feeds come with their articles; the selection is the feed's item path.
  const { data: feedsData, isLoading: feedsLoading } = useRSSFeeds()
  const addFeed = useAddRSSFeed()
  const removeFeed = useRemoveRSSFeed()
  const markAsRead = useMarkRSSAsRead()

  const feeds = feedsData || []
  const currentFeed = feeds.find((feed) => feed.path === selectedFeed)
  const items = currentFeed?.articles || []

  const handleAddFeed = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFeedUrl) return

    try {
      await addFeed.mutateAsync(newFeedUrl)
      setNewFeedUrl('')
      toast.success(t("rss.feedAdded"))
    } catch {
      toast.error(t("rss.addFailed"))
    }
  }

  const handleRemoveFeed = async (path: string) => {
    try {
      await removeFeed.mutateAsync(path)
      if (selectedFeed === path) {
        setSelectedFeed(null)
      }
      toast(t("rss.feedRemoved"))
    } catch {
      toast.error(t("rss.removeFailed"))
    }
  }

  if (feedsLoading) {
    return <div className="text-center py-8 text-muted-foreground">{t("rss.loadingFeeds")}</div>
  }

  return (
    <div className="flex flex-col md:flex-row gap-4">
      {/* Feeds sidebar */}
      <div className="w-full md:w-64 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t("rss.feeds")}</h2>
          <Dialog>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline">
                <Plus className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("rss.addTitle")}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleAddFeed} className="space-y-4">
                <Input
                  placeholder={t("rss.feedUrl")}
                  value={newFeedUrl}
                  onChange={(e) => setNewFeedUrl(e.target.value)}
                  required
                />
                <Button type="submit" className="w-full" disabled={addFeed.isPending}>
                  {t("rss.addFeed")}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {feeds.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
            <Rss className="h-10 w-10 text-muted-foreground/40" />
            <p className="text-sm font-medium text-muted-foreground">{t("rss.noFeeds")}</p>
            <p className="text-xs text-muted-foreground/70">{t("rss.noFeedsHint")}</p>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="default" className="gap-2 mt-1">
                  <Plus className="h-4 w-4" />
                  {t("rss.addFirst")}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("rss.addTitle")}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleAddFeed} className="space-y-4">
                  <Input
                    placeholder={t("rss.feedUrl")}
                    value={newFeedUrl}
                    onChange={(e) => setNewFeedUrl(e.target.value)}
                    required
                  />
                  <Button type="submit" className="w-full" disabled={addFeed.isPending}>
                    {t("rss.addFeed")}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        ) : (
          feeds.map((feed) => {
            const unreadCount = feed.articles.filter((a) => !a.isRead).length
            return (
            <Card 
              key={feed.path}
              className={`cursor-pointer hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selectedFeed === feed.path ? 'border-primary' : ''}`}
              onClick={() => setSelectedFeed(feed.path)}
              role="button"
              aria-pressed={selectedFeed === feed.path}
              {...activateOnKey(() => setSelectedFeed(feed.path))}
            >
              <CardContent className="p-3">
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm truncate">{feed.title}</p>
                    <p className="text-xs text-muted-foreground truncate">{feed.url}</p>
                    {feed.isLoading ? (
                      <p className="text-xs text-muted-foreground">{t("rss.feedLoading")}</p>
                    ) : feed.hasError ? (
                      <p className="text-xs text-destructive">{t("rss.feedError")}</p>
                    ) : null}
                    {unreadCount > 0 && (
                      <span className="text-xs bg-primary text-primary-foreground px-1.5 py-0.5 rounded">
                        {unreadCount}
                      </span>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleRemoveFeed(feed.path)
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                    aria-label={t("rss.removeFeed", { name: feed.title })}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
            )
          })
        )}
      </div>

      {/* Articles */}
      <div className="flex-1">
        {currentFeed ? (
          items.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              {currentFeed.isLoading ? t("rss.loadingArticles") : t("rss.noArticles")}
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => {
                // Articles without a page link still point to their torrent.
                const href = item.link || item.torrentURL
                const open = () => {
                  if (!item.isRead)
                    markAsRead.mutate({ itemPath: currentFeed.path, articleId: item.id })
                }
                return (
                <Card key={item.id}>
                  <CardContent className="p-3">
                    <div className="flex items-start gap-2">
                      <Rss className="h-4 w-4 mt-1 text-muted-foreground flex-shrink-0" />
                      <div className="min-w-0 flex-1">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={open}
                          className={`text-sm hover:underline ${item.isRead ? 'text-muted-foreground' : 'font-medium'}`}
                        >
                          {item.title}
                        </a>
                        {item.date && (
                          <p className="text-xs text-muted-foreground">{item.date}</p>
                        )}
                        {item.description && (
                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                            {item.description}
                          </p>
                        )}
                      </div>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={open}
                          className="flex-shrink-0"
                          aria-label={t("rss.openArticle", { title: item.title })}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                    </div>
                  </CardContent>
                </Card>
                )
              })}
            </div>
          )
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            {t("rss.selectFeed")}
          </div>
        )}
      </div>
    </div>
  )
}
