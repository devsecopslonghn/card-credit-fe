import { createRoot } from 'react-dom/client';
import type { Greeting } from '../shared/domain';

const root = createRoot(document.getElementById('root')!);
function show(message: string) {
  root.render(
    <main style={{ display: 'grid', minHeight: '100svh', placeItems: 'center', fontFamily: 'system-ui' }}>
      <h1>{message}</h1>
    </main>
  );
}

fetch('/api/hello')
  .then(async response => {
    if (!response.ok) throw new Error('API unavailable');
    const greeting: Greeting = await response.json();
    show(greeting.message);
  })
  .catch(() => show('Service unavailable'));
