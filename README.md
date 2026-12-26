# Polity Atlas · 政体星图

**简体中文** · [English](README.en.md)　 [打开网站 ↗](https://polity.noreason.fun/)

总统和总理，谁任命谁，谁能让谁下台？171 个国家的答案都在这里，做成了一片星空和一座座能拉动的纸大厦。免费，免登录。

<p align="center">
  <img src="docs/media/model-france.webp" width="18%" alt="法国的纸模">
  <img src="docs/media/model-uk.webp" width="18%" alt="英国的纸模">
  <img src="docs/media/model-japan.webp" width="18%" alt="日本的纸模">
  <img src="docs/media/model-switzerland.webp" width="18%" alt="瑞士的纸模">
  <img src="docs/media/model-kenya.webp" width="18%" alt="肯尼亚的纸模">
</p>

八个国家的纸模是单独画的，其余 163 国用同一套零件，照各自的规则拼。

- **找**　每颗星是一个国家。按元首怎么来、议会几个院分堆，或者直接搜国名、机构和条文。
- **拉**　每国一根拉杆。拉到底，就看完了领导政府的人怎么上任，又怎么离任。
- **比**　任选两国并排放，先说差在哪里，再让两根拉杆一起动。
- **查**　每个结论都写着依据哪一条，附上来源网址。四分之三还能直接读到原文和译文。

<p align="center">
  <img src="docs/media/sky.webp" width="23%" alt="星空">
  <img src="docs/media/paper.webp" width="23%" alt="拉动纸模">
  <img src="docs/media/compare.webp" width="23%" alt="两国对比">
  <img src="docs/media/source.webp" width="23%" alt="条文和出处">
</p>

第一次用，点页面上的「第一次来？」，拿西班牙走五步，就会看别的国家了。

资料照各国官方文本整理，查到 2026 年 12 月下旬，每国都另外复核过一遍。没有请法律专业人士审校，别当法律意见用。收录范围按联合国会员国名单，还有 22 国没做，它们正在过渡期、宪法刚改过还没有定论，或者还没有找到最新的官方全文，[每一国的情况](https://polity.noreason.fun/?lang=zh#/about?s=without)写在网站上。国名和大洲分区照联合国统计司的名单，不表示对任何地方的法律地位或边界有看法。[概念体系](ontology/README.md) · [数据怎么读](contract/README.md) · [参考过的资料](ontology/REFERENCES.md)

## 本地运行

需要 Node.js 24 和 Python 3.11，或者更高的版本。不用密钥，也不连别的服务。

```sh
git clone https://github.com/KaiyuanGONG/polity-atlas-studio.git
cd polity-atlas-studio/web
npm ci
npm run data
npm run dev
```

打开 [localhost:5173](http://localhost:5173)。改了 `data/` 里的资料，再运行一次 `npm run data`。

网页用 TypeScript、PixiJS 和自己写的 WebGL2 纸模引擎，打包出来全是静态文件。资料用 Python 核对和生成。网站在 [polity.noreason.fun](https://polity.noreason.fun/)。

[网页](web/README.md) · [维护](docs/maintenance.md) · [许可](LICENSE.md)，可以拿去学、拿去改，不能商用。

Created by Kyberagerie. · [NoReason.fun](https://noreason.fun/)
