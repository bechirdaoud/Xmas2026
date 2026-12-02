# Xmas2026 trip journal sample

**Atlantic Weekend** is an illustrative trip journal. The public sample shows a daily plan, clickable map, stays and a budget with a contingency toggle. Its dates, accommodations and budget are fictional.

## Run the password-protected sample

With Node 22.12 or later:

```sh
npm run set-password
npm run build
npm start
```

Open the loopback URL from the terminal. Choose your own password when prompted. The prompt hides your input and creates an ignored local password verifier and session key. For network hosting, put the Node listener behind HTTPS and keep Secure cookies enabled. Have the host route the entire origin to this listener so HTML, JavaScript, images and map data use the same access check.

Run `npm test` to check login, protected assets, session expiry and login rate limiting. Change the fictional example in `site/site.js`.

## Media credits

- Porto’s Ribeira by Paula Santos. [Source](https://commons.wikimedia.org/wiki/File:Porto_Ribeira.jpg)
- Praza do Obradoiro by LANOEL. [Source](https://commons.wikimedia.org/wiki/File:Catedral_de_Santiago_de_Compostela_y_Plaza_del_Obradoiro_-_panoramio.jpg)
- Both photos were resized and converted to WebP under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- The schematic basemap uses mainland boundaries simplified and reprojected from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/).
