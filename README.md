# Wordnerd 3D website

Jekyll site for [wordnerd3d.com](https://wordnerd3d.com), published by GitHub Pages
on pushes to `main`.

## Local preview

Run `docker compose up` and open [localhost:4000](http://localhost:4000).
The [Docker setup](docker-compose.yml) caches gems in a volume and exposes LiveReload
on port 35729. Restart after editing [_config.yml](_config.yml). Stop with Ctrl+C
and use `docker compose down` to remove the container.

## Pages and languages

English pages live at the root and Norwegian Bokmål under `/nb/`. Each URL needs its
own source file, even when two languages share identical HTML. For short pages use
`layout: default`, shared markup in [_includes/pages/](_includes/pages/) and strings
in [_data/i18n/](_data/i18n/). Long pages use `layout: markdown` and translated prose.

Include [i18n.html](_includes/i18n.html) in page bodies before reading strings.
It derives the language, URL prefix, unprefixed path and translation key. For example

```liquid
{% include i18n.html %}
<a href="{% include lang_url.html path='/support/' %}">{{ t.nav.support | default: t_en.nav.support }}</a>
```

Use square brackets for placeholders such as `[name]`. Empty strings trigger fallback.

### Adding a language

1. Add its code to `languages` and a matching `defaults` scope in [_config.yml](_config.yml).
2. Translate [en.yml](_data/i18n/en.yml) and update `lang_names` in every language.
   Add badges and screenshots under `content/img/<code>/`. Set image keys as files arrive.
3. Copy the home, support, invite, daily and get HTML shells under the language prefix.
   Preserve `noindex` and `store_redirect` where present.
4. Translate press, privacy, terms and delete-account pages. For partial coverage,
   list available languages in the page's `translated` front matter.
5. Add the `/<code>/invite` and `/<code>/daily` paths in the client's `autoloads/deeplink/deeplink.tscn`.
   The [Apple association file](.well-known/apple-app-site-association) already matches
   language prefixes. [Android App Links](.well-known/assetlinks.json) use the Play
   app signing certificate fingerprint.

## Invite, daily puzzle and download links

[Language detection](_includes/lang-detect.html) normally redirects from unprefixed
pages, preferring the visitor's choice over browser language. Invite and daily pages are in
`reader_lang_paths` so any prefix can redirect. The link preview keeps the sender's
language while the visitor sees their own.

[The daily puzzle page](_includes/pages/daily.html) is where shared puzzles lead. It opens the
app where that is installed, and otherwise [draws](js/daily.js) the open puzzle's board and rack
from the game server (`game_api_url`), above the store badges. `?w=<list>` picks the word list,
with English as the fallback. When it isn't the reader's language, a link leads to theirs
(`daily.switch`, only for languages with a word list). Preview it against a local server with
`localhost:4000/daily/?api=http://localhost:3000`.

[The download page](get/index.html) shows store badges before
[opening the device's store](_includes/store-redirect.html) once per tab.
For QR campaigns, `/get/?ct=<CODE>` adds the configured provider token, campaign code
and `mt=8` to both automatic and manual App Store links.

## Link preview images

`content/img/og-image.jpg` (every page) and `content/img/<code>/og-daily.jpg` (the daily puzzle) are
rendered from the game's tiles by `editor/og_image/og_image.tscn` in the client repo; its script
holds the texts and the command. A page's own image is `og_image` under its key in `_data/i18n/`.
Apps cache previews by address, so give a redesigned image a new file name.
