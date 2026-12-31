import { extrairYoutubeId } from './youtube.util';

describe('extrairYoutubeId', () => {
  const id = 'dQw4w9WgXcQ';
  it.each([
    id,
    `https://www.youtube.com/watch?v=${id}&t=10`,
    `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/embed/${id}`,
    `https://m.youtube.com/shorts/${id}`,
    `https://www.youtube-nocookie.com/embed/${id}`,
  ])('aceita %s', (entrada) => expect(extrairYoutubeId(entrada)).toBe(id));

  it.each([
    '',
    'curto',
    `https://evil.com/watch?v=${id}`,
    `https://youtube.com.evil.com/watch?v=${id}`,
    `javascript:alert(1)//youtu.be/${id}`,
    `ftp://youtu.be/${id}`,
    'https://www.youtube.com/watch?v=<script>',
    'https://www.youtube.com/playlist?list=PL123',
  ])('rejeita %s', (entrada) => expect(extrairYoutubeId(entrada)).toBeNull());
});
