import cn.edu.campus.food.FoodDiaryApplication;
import org.springframework.boot.SpringApplication;
import java.awt.*;
import java.awt.event.WindowAdapter;
import java.awt.event.WindowEvent;
import java.io.*;
import java.net.URI;
import java.nio.channels.*;
import java.nio.file.*;
import java.util.TimeZone;
import javax.swing.*;

public final class DiaryDesktop {
    private static final Path HOME = Path.of(System.getenv("LOCALAPPDATA"), "CampusFoodDiary");
    private static final Path PORT = HOME.resolve("server.port");
    private static final JFrame window = new JFrame("校园食记");
    private static final JLabel status = new JLabel("正在准备食堂目录和本地数据…");
    private static final JTextField address = new JTextField(32);
    private static final JButton open = new JButton("打开食记");
    private static final JButton quit = new JButton("退出程序");
    private static final Color BLUE = new Color(0x2356d6);
    private static FileChannel channel;
    private static FileLock lock;

    private static void createWindow() {
        var font = new Font("Microsoft YaHei UI", Font.PLAIN, 14);
        var icon = new ImageIcon(DiaryDesktop.class.getResource("/rice.png"));
        window.setIconImage(icon.getImage());
        var panel = new JPanel(new BorderLayout(0, 14));
        panel.setBackground(Color.WHITE);
        panel.setBorder(BorderFactory.createEmptyBorder(22, 24, 20, 24));
        var heading = new JLabel("校园食记", new ImageIcon(icon.getImage()
                .getScaledInstance(42, 42, Image.SCALE_SMOOTH)), SwingConstants.LEFT);
        heading.setFont(font.deriveFont(Font.BOLD, 24f));
        heading.setIconTextGap(10);
        panel.add(heading, BorderLayout.NORTH);
        var body = new JPanel(new GridLayout(0, 1, 0, 6));
        body.setOpaque(false);
        status.setFont(font);
        status.setForeground(BLUE);
        body.add(status);
        address.setEditable(false);
        address.setText("启动后会自动打开默认浏览器");
        address.setFont(font);
        address.setBackground(new Color(0xf3f6fc));
        address.setBorder(BorderFactory.createEmptyBorder(6, 8, 6, 8));
        body.add(address);
        var note = new JLabel("使用时可最小化此窗口。关闭窗口会停止本机服务。");
        note.setFont(font.deriveFont(13f));
        body.add(note);
        panel.add(body);
        var actions = new JPanel(new FlowLayout(FlowLayout.RIGHT, 0, 0));
        actions.setOpaque(false);
        for (var button : new JButton[]{quit,open}) {
            button.setFont(font);
            button.setFocusPainted(false);
            button.setPreferredSize(new Dimension(108, 36));
            button.setBackground(button == open ? BLUE : Color.WHITE);
            button.setForeground(button == open ? Color.WHITE : Color.DARK_GRAY);
            actions.add(button);
            if (button == quit) actions.add(Box.createHorizontalStrut(10));
        }
        open.setEnabled(false);
        open.addActionListener(e -> browse(address.getText()));
        quit.addActionListener(e -> stop());
        window.setDefaultCloseOperation(JFrame.DO_NOTHING_ON_CLOSE);
        window.addWindowListener(new WindowAdapter() {
            public void windowClosing(WindowEvent e) { stop(); }
        });
        panel.add(actions, BorderLayout.SOUTH);
        window.setContentPane(panel);
        window.pack();
        window.setLocationRelativeTo(null);
        window.setVisible(true);
    }

    private static void stop() {
        if (!quit.isEnabled()) return;
        quit.setEnabled(false);
        open.setEnabled(false);
        status.setText("正在关闭本机服务…");
        new Thread(() -> System.exit(0)).start();
    }

    private static String url(int port) {
        return "http://127.0.0.1:" + port + "/prototype/index.html";
    }

    private static boolean browse(String url) {
        try {
            Desktop.getDesktop().browse(URI.create(url));
            return true;
        } catch (Exception e) {
            SwingUtilities.invokeLater(() -> status.setText("请复制下方地址到浏览器打开"));
            return false;
        }
    }

    public static void main(String[] args) throws Exception {
        TimeZone.setDefault(TimeZone.getTimeZone("Asia/Shanghai"));
        SwingUtilities.invokeAndWait(DiaryDesktop::createWindow);
        try {
            Files.createDirectories(HOME.resolve("data"));
            channel = FileChannel.open(HOME.resolve("instance.lock"),
                    StandardOpenOption.CREATE, StandardOpenOption.WRITE);
            lock = channel.tryLock();
            if (lock == null) {
                for (int i = 0; i < 120; i++) {
                    if (Files.exists(PORT)) {
                        int port = Integer.parseInt(Files.readString(PORT).trim());
                        if (port > 0 && port <= 65535) {
                            SwingUtilities.invokeAndWait(() -> address.setText(url(port)));
                            if (browse(url(port))) System.exit(0);
                            return;
                        }
                    }
                    Thread.sleep(250);
                }
                throw new IOException("另一个窗口正在启动或关闭，请稍后重试");
            }
            Files.deleteIfExists(PORT);
            Runtime.getRuntime().addShutdownHook(new Thread(() -> {
                try { Files.deleteIfExists(PORT); } catch (IOException ignored) {}
            }));
            String dir = HOME.toString().replace('\\', '/');
            var ctx = SpringApplication.run(FoodDiaryApplication.class,
                    "--spring.config.location=classpath:/application.properties",
                    "--server.address=127.0.0.1", "--server.port=0",
                    "--spring.datasource.url=jdbc:h2:file:" + dir + "/data/food-diary;DB_CLOSE_ON_EXIT=FALSE;WRITE_DELAY=0",
                    "--app.storage-path=" + dir + "/uploads",
                    "--logging.file.name=" + dir + "/logs/food-diary.log");
            int port = ctx.getEnvironment().getRequiredProperty("local.server.port", Integer.class);
            Files.move(Files.writeString(HOME.resolve("port.tmp"), Integer.toString(port)),
                    PORT, StandardCopyOption.REPLACE_EXISTING);
            SwingUtilities.invokeAndWait(() -> {
                status.setText("已启动，数据保存在此电脑的当前用户目录中");
                address.setText(url(port));
                open.setEnabled(true);
            });
            browse(url(port));
        } catch (Throwable e) {
            Path log = HOME.resolve("startup-error.txt");
            try (var writer = new PrintWriter(Files.newBufferedWriter(log))) {
                e.printStackTrace(writer);
            } catch (IOException ignored) {}
            SwingUtilities.invokeLater(() -> {
                status.setForeground(new Color(0xad2020));
                status.setText("启动失败，请检查用户目录是否可写或查看错误记录");
                address.setText(log.toString());
                address.setCaretPosition(0);
            });
        }
    }
}
