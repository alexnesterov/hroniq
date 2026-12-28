import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from '@tanstack/react-router'
import './styles/index.css'
import { sessionQuery } from '@/entities/session'
import { UpdateToast } from '@/features/pwa-update'
import { createQueryClient } from './providers/queryClient'
import { createAppRouter } from './router'

const queryClient = createQueryClient(() => {
  // Сессия сброшена: guard /login не отправит обратно в журнал.
  queryClient.setQueryData(sessionQuery.queryKey, null)
  void router.navigate({ to: '/login', search: {} })
})
const router = createAppRouter(queryClient)

// Убираем статический сплэш из index.html, когда первая страница уже нарисована:
// onResolved срабатывает после загрузки данных и шрифтов в loader'ах и коммита в DOM.
const unsubscribe = router.subscribe('onResolved', () => {
  document.getElementById('boot-splash')?.remove()
  unsubscribe()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <UpdateToast />
    </QueryClientProvider>
  </StrictMode>,
)
