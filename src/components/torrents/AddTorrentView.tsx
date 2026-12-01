import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useTranslation } from "@/i18n";
import { AddTorrentForm } from './AddTorrentForm'

export function AddTorrentView() {
  const { t } = useTranslation()

  return (
    <div className="max-w-xl mx-auto">
      <Card>
        <CardHeader>
          <CardTitle>{t("add.title")}</CardTitle>
          <CardDescription>{t("add.pageHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <AddTorrentForm autoFocus />
        </CardContent>
      </Card>
    </div>
  )
}
