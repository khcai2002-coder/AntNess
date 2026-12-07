import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {LanguageProvider} from './lib/LanguageContext.tsx';
import {WorkspaceProvider} from './store/WorkspaceProvider.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <LanguageProvider>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </LanguageProvider>,
);
