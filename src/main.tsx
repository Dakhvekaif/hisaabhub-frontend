import React from 'react'
import ReactDOM from 'react-dom/client'
import { AppProviders, ErrorBoundary } from './app/providers'
import { AppRouter } from './app/router'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AppProviders>
      <ErrorBoundary>
        <AppRouter />
      </ErrorBoundary>
    </AppProviders>
  </React.StrictMode>,
)
