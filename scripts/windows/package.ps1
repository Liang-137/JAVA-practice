#requires -Version 7.0
param([string]$Jar = "$PSScriptRoot\..\..\target\food-diary-0.1.0.jar")
$ErrorActionPreference = 'Stop'
$jdk = Join-Path $env:JAVA_HOME bin
$jarFile = (Resolve-Path -LiteralPath $Jar).Path
$target = Split-Path $jarFile
$work = Join-Path $target ('win-' + [guid]::NewGuid().ToString('N').Substring(0,8))
$inputDir = Join-Path $work input
$dist = Join-Path $work dist
$app = Join-Path $dist '校园食记'
$zip = Join-Path $target '校园食记-Windows-x64.zip'
New-Item -ItemType Directory -Path $inputDir,$dist | Out-Null
[IO.Compression.ZipFile]::ExtractToDirectory($jarFile, "$work\spring")
$classes = "$work\spring\BOOT-INF\classes"
Copy-Item "$work\spring\BOOT-INF\lib\*.jar" $inputDir

# Reuse the rice ball in the web interface as the executable and window icon.
Add-Type -AssemblyName System.Drawing
$source = Get-Content "$classes\static\prototype\assets\sprites.js" -Raw
$grid = [regex]::Matches([regex]::Match($source,'(?s)logo:\s*\[(.*?)\]').Groups[1].Value, "'([.xw]+)'")
if ($grid.Count -lt 1) {throw 'Missing rice graphic'}
$icon = [IO.BinaryWriter]::new([IO.File]::Create("$work\rice.ico"))
try {
    $sizes = @(16,32,48,64,128,256)
    $icon.Write([uint16]0)
    $icon.Write([uint16]1)
    $icon.Write([uint16]$sizes.Count)
    $offset = 6 + 16 * $sizes.Count
    $images = @()
    foreach ($n in $sizes) {
        $bmp = [Drawing.Bitmap]::new($n,$n)
        $g = [Drawing.Graphics]::FromImage($bmp)
        $g.Clear([Drawing.Color]::FromArgb(56,106,255))
        $cell = [Math]::Max(1,[int][Math]::Floor($n/18))
        $y = [Math]::Floor(($n-$cell*$grid.Count)/2)
        foreach ($row in $grid) {
            $line = $row.Groups[1].Value
            $x = [Math]::Floor(($n-$cell*$line.Length)/2)
            foreach ($c in $line.ToCharArray()) {
                if ($c -ne '.') {
                    $brush = if ($c -eq 'w') {[Drawing.Brushes]::White} else {[Drawing.Brushes]::Black}
                    $g.FillRectangle($brush,[int]$x,[int]$y,$cell,$cell)
                }
                $x += $cell
            }
            $y += $cell
        }
        $ms = [IO.MemoryStream]::new()
        $bmp.Save($ms,[Drawing.Imaging.ImageFormat]::Png)
        $images += ,$ms.ToArray()
        $icon.Write([byte]($n%256))
        $icon.Write([byte]($n%256))
        $icon.Write([uint16]0)
        $icon.Write([uint16]1)
        $icon.Write([uint16]32)
        $icon.Write([int]$ms.Length)
        $icon.Write([int]$offset)
        $offset += $ms.Length
        $ms.Dispose()
        $g.Dispose()
        $bmp.Dispose()
    }
    foreach ($bytes in $images) { $icon.Write([byte[]]$bytes) }
    [IO.File]::WriteAllBytes("$classes\rice.png",$images[-1])
} finally { $icon.Dispose() }

& "$jdk\javac.exe" --release 17 -encoding UTF-8 -cp "$classes;$inputDir\*" -d $classes "$PSScriptRoot\DiaryDesktop.java"
if ($LASTEXITCODE) {throw 'Launcher compile failed'}
& "$jdk\jar.exe" --create --file "$inputDir\diary.jar" -C $classes .
if ($LASTEXITCODE) {throw 'JAR assembly failed'}
$packageArgs = @(
    '--type','app-image','--name','校园食记','--app-version','0.1.0',
    '--input',$inputDir,'--dest',$dist,'--main-jar','diary.jar','--main-class','DiaryDesktop',
    '--icon',"$work\rice.ico",'--java-options','-Djava.awt.headless=false',
    '--java-options','-Dfile.encoding=UTF-8','--java-options','-Duser.timezone=Asia/Shanghai',
    '--add-modules','java.se,jdk.unsupported,jdk.crypto.ec,jdk.charsets,jdk.localedata,jdk.zipfs,jdk.management,jdk.naming.dns,jdk.security.auth,jdk.crypto.mscapi'
)
& "$jdk\jpackage.exe" @packageArgs
if ($LASTEXITCODE) {throw 'jpackage failed'}
if (Test-Path "$env:JAVA_HOME\LICENSE") {Copy-Item "$env:JAVA_HOME\LICENSE" "$app\runtime\LICENSE"}
@'
校园食记   |   Windows 10 / 11 · x64

1. 将整个压缩包解压到本地，保留 app 和 runtime 文件夹。
2. 双击「校园食记.exe」。等待几秒，默认浏览器会自动打开。
3. 首次使用请点击「登录 / 注册」，选择「立即注册」。账号仅在这台电脑的当前 Windows 用户下有效。
4. 从「菜谱」选择食堂、楼层和档口，添加第一道菜。也可以添加外卖商家。

使用期间可以最小化启动窗口。关闭网页后，点击「打开食记」即可重新进入。
如果浏览器没有自动打开，请复制窗口中的地址。每次启动地址可能变化，请使用当次地址。
点击「退出程序」或关闭启动窗口即可结束。使用时不需要安装 Java 或连接互联网。

本机数据
在资源管理器地址栏输入 %LOCALAPPDATA%\CampusFoodDiary 可找到数据和日志。
更换电脑前先退出程序，备份整个目录。在另一台电脑上退出程序后恢复至同一位置。
恢复前请另行备份目标电脑的已有数据。不要把个人数据目录发给其他人。
更新程序时可直接解压到新目录。请保留自己的密码，离线账号没有在线找回功能。

本包内置 Java 运行环境，免费分发。许可文件见 runtime\LICENSE 和 runtime\legal。
'@ | Set-Content -Encoding utf8BOM "$app\使用说明.txt"
[IO.Compression.ZipFile]::CreateFromDirectory($dist,"$work\package.zip",[IO.Compression.CompressionLevel]::Optimal,$false,[Text.Encoding]::UTF8)
Copy-Item -LiteralPath "$work\package.zip" -Destination $zip
Get-Item $zip | Select-Object FullName,Length
