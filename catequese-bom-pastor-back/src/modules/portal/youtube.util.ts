const ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const HOSTS_WATCH = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com']);

/**
 * Extrai o ID de 11 caracteres de um vídeo oficial do YouTube. Aceita só o ID ou URLs de youtube.com / youtu.be
 * (watch, embed, shorts, live). Qualquer outro host, protocolo ou formato devolve null.
 */
export function extrairYoutubeId(entrada: string | null | undefined): string | null {
  const texto = (entrada ?? '').trim();
  if (!texto) return null;
  if (ID_REGEX.test(texto)) return texto;

  let url: URL;
  try {
    url = new URL(texto);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase();
  let candidato: string | null = null;
  if (host === 'youtu.be') {
    candidato = url.pathname.split('/')[1] ?? null;
  } else if (HOSTS_WATCH.has(host)) {
    const partes = url.pathname.split('/').filter(Boolean);
    if (partes[0] === 'watch') candidato = url.searchParams.get('v');
    else if (['embed', 'shorts', 'live', 'v'].includes(partes[0] ?? '')) candidato = partes[1] ?? null;
  } else if (host === 'www.youtube-nocookie.com' || host === 'youtube-nocookie.com') {
    const partes = url.pathname.split('/').filter(Boolean);
    if (partes[0] === 'embed') candidato = partes[1] ?? null;
  }
  return candidato && ID_REGEX.test(candidato) ? candidato : null;
}

export function youtubeEmbedUrl(id: string): string {
  return `https://www.youtube-nocookie.com/embed/${id}`;
}

export function youtubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}
