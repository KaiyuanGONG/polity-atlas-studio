# Polity Atlas

[简体中文](README.md) · **English**　 [Open the atlas ↗](https://polity.noreason.fun/)

Who appoints the prime minister, and who can remove them? The answers for 171 countries, as a star map and a shelf of pull-tab paper buildings. Free, no account.

<p align="center">
  <img src="docs/media/model-france.webp" width="18%" alt="Paper model of France">
  <img src="docs/media/model-uk.webp" width="18%" alt="Paper model of the United Kingdom">
  <img src="docs/media/model-japan.webp" width="18%" alt="Paper model of Japan">
  <img src="docs/media/model-switzerland.webp" width="18%" alt="Paper model of Switzerland">
  <img src="docs/media/model-kenya.webp" width="18%" alt="Paper model of Kenya">
</p>

Eight of the models were drawn one by one. The other 163 share a set of parts, put together by each country’s own rules.

- **Find.** Every star is a country. Group them by how the head of state is chosen or how many houses parliament has, or search for a country, an institution or an article.
- **Pull.** One lever per country. Pull it all the way and you have seen how the person leading the government gets in, and how they go.
- **Compare.** Put any two countries side by side. It tells you where they differ, then moves both levers together.
- **Check.** Every finding names the article behind it and links to its source. Three in four also open to the original wording with a translation.

<p align="center">
  <img src="docs/media/sky-en.webp" width="23%" alt="The star map">
  <img src="docs/media/paper-en.webp" width="23%" alt="Pulling a paper model">
  <img src="docs/media/compare-en.webp" width="23%" alt="Two countries side by side">
  <img src="docs/media/source-en.webp" width="23%" alt="An article and its source">
</p>

New here? Tap **New here?** and take five short steps through Spain. After that you can read any other country.

The entries follow each country’s official texts as they stood in late December 2026, and every country was checked a second time. No legal professional has reviewed them, so please don’t treat them as legal advice. Coverage follows the list of United Nations member states, and 22 of them are still missing. They are in a transition period, have a recent change that is not settled yet, or have no up-to-date official text that could be found. [The reason for each one](https://polity.noreason.fun/?lang=en#/about?s=without) is on the site. Country names and regions follow the United Nations Statistics Division list and imply no opinion on the legal status or borders of any place. The notes on [concepts](ontology/README.md), [reading the data](contract/README.md) and [references](ontology/REFERENCES.md) are in Chinese.

## Run locally

Node.js 24+ and Python 3.11+. No keys, no outside services.

```sh
git clone https://github.com/KaiyuanGONG/polity-atlas-studio.git
cd polity-atlas-studio/web
npm ci
npm run data
npm run dev
```

Open [localhost:5173](http://localhost:5173). After changing anything in `data/`, run `npm run data` again.

TypeScript, PixiJS and a small WebGL2 engine written for the paper models. The build is static files only. Python checks and prepares the data. The site is at [polity.noreason.fun](https://polity.noreason.fun/).

[Web app](web/README.md) · [Maintenance](docs/maintenance.md) · [Licence](LICENSE.md): learn from it and change it, but not for commercial use.

Created by Kyberagerie. · [NoReason.fun](https://noreason.fun/)
