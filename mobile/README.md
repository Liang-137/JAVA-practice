# 校园食记手机版

手机版复用 `src/main/resources/static/prototype` 中的页面、校园目录、像素图和交互。构建脚本只在手机版入口加载本地数据模块。Java 版继续使用原有接口和账号。

## 使用

- 首次联网打开后，到「我的」确认显示「已支持离线使用」。建议先选定一个常用浏览器或添加到桌面，再开始记录。微信内置浏览器、系统浏览器和独立应用的存储可能分开。
- 点「去选档口」，依次选择食堂、楼层、档口和「添加菜品并记餐」。外卖先到「外卖商家」添加商家。初始菜谱为空。
- 个人数据和照片写入当前浏览器的 IndexedDB，不上传，不与电脑版或其他设备自动同步。避免使用无痕浏览。清理网站数据、换机或换浏览器前，在「我的 → 备份与恢复」导出完整 JSON。照片也包含在内，请妥善保管。恢复会替换当前全部本机记录，选好文件并确认后才会写入。
- 记餐支持食堂与外卖混选。实付填写这道菜所有份数的总价。照片使用 JPEG 或 PNG，单张最多 5 MB，记餐时整餐照片合计最多 6 MB。

## 构建和预览

安装 Node.js 22 或更高版本后，从项目根目录执行以下命令。预览和构建不需要安装第三方库。

```powershell
node mobile/build.mjs
node mobile/preview.cjs
```

用浏览器打开 [本机预览](http://127.0.0.1:4177/JAVA-practice/)，按 Ctrl+C 停止前台预览。此地址仅限本机。不要直接双击 HTML。更新版本后关闭所有旧页面再打开，使新版离线缓存生效。

## 发布

本仓库的 GitHub Pages 已配置为从 `gh-pages` 分支的根目录发布。合并到 `main` 只更新源码。要更新线上版本，先构建并运行下方测试，再将 `target/mobile` 中的静态文件（含 `.nojekyll`）提交到 `gh-pages` 根目录。不要将测试文件、个人备份或整个项目发布到该分支。

部署成功后访问 [手机版](https://liang-137.github.io/JAVA-practice/)。[二维码](pages-qr.png) 指向同一地址。若仓库改名、改用自定义域名或更换账号，需重新确认发布网址和二维码。手机上的数据绑定原网站，迁移前请导出备份。

## 自动测试

在安装了 Chrome 的 Windows 电脑上运行。测试使用随机本机端口和独立临时浏览器，不修改平时使用的食记。

```powershell
node mobile/build.mjs
npm install --prefix target/check --no-audit --no-fund playwright-core
$env:NODE_PATH = "$PWD/target/check/node_modules"
node mobile/smoke.cjs
```

测试会在首次缓存后切换到断网状态，覆盖档口和商家、联合记餐、评分和照片、标记、来源筛选、预算、备份恢复、历史补记、编辑和小屏布局。
