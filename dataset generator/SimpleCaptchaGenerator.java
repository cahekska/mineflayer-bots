import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.font.FontRenderContext;
import java.awt.font.GlyphVector;
import java.awt.geom.AffineTransform;
import java.awt.geom.CubicCurve2D;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

public class SimpleCaptchaGenerator {

    private static final int FINAL_SIZE = 128;
    private static final int RENDER_SIZE = 512;
    private static final String CHARACTERS = "abcdefghijklmnopqrstuvwxyz0123456789";
    private static final int LENGTH = 3;
    private static final int COUNT = 10000;

    private static final Random random = new Random();

    public static void main(String[] args) throws IOException {
        File outputDir = new File("output");
        if (!outputDir.exists()) outputDir.mkdirs();

        FileWriter writer = new FileWriter(new File(outputDir, "captchas.csv"));
        writer.write("filename,text\n");

        for (int i = 0; i < COUNT; i++) {
            String text = generateRandomText();
            // NEW: Передаем outputDir и i для генерации имени файла
            BufferedImage image = generateCaptchaImage(text, outputDir, i);

            String filename = "captcha_" + i + ".png";
            File imageFile = new File(outputDir, filename);
            ImageIO.write(image, "png", imageFile);

            writer.write(filename + "," + text + "\n");
        }

        writer.close();
    }

    // NEW: Добавлены параметры outputDir и index
    private static BufferedImage generateCaptchaImage(String text, File outputDir, int index) throws IOException {
        // NEW: Список для хранения bounding boxes
        List<Rectangle2D> charBoundingBoxes = new ArrayList<>();

        BufferedImage largeImage = new BufferedImage(RENDER_SIZE, RENDER_SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = largeImage.createGraphics();

        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        Color base = new Color(0, 00, 0);
        int tileSize = 64;
        for (int y = 0; y < RENDER_SIZE; y += tileSize) {
            for (int x = 0; x < RENDER_SIZE; x += tileSize) {
                g.setColor(base);
                g.fillRect(x, y, tileSize, tileSize);
            }
        }

        // Цвета
        Color textColor = getRandomColor(0, 100);
        Color lineColor = getRandomColor(50, 200);

        // Линии
        g.setColor(lineColor);
        for (int i = 0; i < 3; i++) {
            g.setStroke(new BasicStroke(6f + random.nextFloat() * 4));
            drawRandomCurve(g, RENDER_SIZE);
        }

        // Шрифт
        String[] fontTypes = {Font.SANS_SERIF, Font.SERIF, Font.MONOSPACED};
        String selectedFont = fontTypes[random.nextInt(fontTypes.length)];
        int fontSize = 160 + random.nextInt(10);
        Font font = new Font(selectedFont, Font.PLAIN, fontSize);

        FontRenderContext frc = g.getFontRenderContext();
        GlyphVector gv = font.createGlyphVector(frc, text);

        float x = 40;
        float y = RENDER_SIZE / 2f + 40;
        /** ///////////////////////////////////////////////////////////////////////////*/
        for (int i = 0; i < gv.getNumGlyphs(); i++) {
            Shape glyph = gv.getGlyphOutline(i);

            AffineTransform transform = new AffineTransform();
            float dx = x + random.nextInt(10);
            float dy = y + (random.nextFloat() - 0.5f) * 40;
            double angle = (random.nextFloat() - 0.5) * 0.5;
            transform.translate(dx, dy);
            transform.rotate(angle);

            Shape transformed = transform.createTransformedShape(glyph);

            // 1. Сначала рисуем основную букву (теперь она будет под тенями)
            g.setColor(textColor);
            g.fill(transformed);

            // 2. Затем рисуем 3D-эффект поверх (смещение в противоположную сторону)
            int depth = 4; // Уменьшаем для более тонкого эффекта
            Color edgeColor = new Color(
                    Math.max(0, textColor.getRed()),
                    Math.max(0, textColor.getGreen()),
                    Math.max(0, textColor.getBlue())
            );

            for (int d = 1; d <= depth; d++) {
                AffineTransform depthTransform = new AffineTransform();
                depthTransform.translate(dx - d, dy - d); // Меняем направление смещения
                depthTransform.rotate(angle);
                Shape depthShape = depthTransform.createTransformedShape(glyph);

                // Плавное изменение прозрачности
                float alpha = 0.9f - (0.2f * d);
                g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, alpha));
                g.setColor(edgeColor);
                g.fill(depthShape);
            }

            // 3. Восстанавливаем полную непрозрачность
            g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, 1.0f));

            // 4. Пересчитываем bounding box с учетом теней
            Rectangle2D mainBounds = transformed.getBounds2D();
            Rectangle2D shadowBounds = new Rectangle2D.Double(
                    dx - depth, dy - depth,
                    mainBounds.getWidth() + depth,
                    mainBounds.getHeight() + depth
            );

            Rectangle2D combinedBounds = mainBounds.createUnion(shadowBounds);
            double padding = combinedBounds.getWidth() * 0.1;
            Rectangle2D paddedBounds = new Rectangle2D.Double(
                    combinedBounds.getX() - padding,
                    combinedBounds.getY() - padding,
                    combinedBounds.getWidth() + 2 * padding,
                    combinedBounds.getHeight() + 2 * padding
            );
            charBoundingBoxes.add(paddedBounds);

            x += gv.getGlyphMetrics(i).getAdvance() * 0.5 + 5;
        }

        g.dispose();

        BufferedImage finalImage = new BufferedImage(FINAL_SIZE, FINAL_SIZE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g2 = finalImage.createGraphics();
        g2.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        g2.drawImage(largeImage, 0, 0, FINAL_SIZE, FINAL_SIZE, null);
        g2.dispose();

        // NEW: Генерация YOLO разметки
        generateYoloAnnotation(charBoundingBoxes, outputDir, index, text);

        return finalImage;
    }

    private static void generateYoloAnnotation(List<Rectangle2D> boundingBoxes, File outputDir, int index, String captchaText) throws IOException {
        StringBuilder yoloAnnotation = new StringBuilder();

        // Проверяем, что количество bounding boxes совпадает с длиной текста
        if (boundingBoxes.size() != captchaText.length()) {
            System.err.println("Warning: Bounding boxes count doesn't match text length for captcha_" + index);
            return;
        }

        for (int i = 0; i < boundingBoxes.size(); i++) {
            Rectangle2D bbox = boundingBoxes.get(i);
            char currentChar = captchaText.charAt(i);

            // Определяем class_id для символа
            int classId;
            if (currentChar >= 'a' && currentChar <= 'z') {
                classId = 10 + (currentChar - 'a');  // a=10, b=11, ..., z=35
            } else if (currentChar >= '0' && currentChar <= '9') {
                classId = currentChar - '0';          // 0=0, 1=1, ..., 9=9
            } else {
                continue; // Пропускаем недопустимые символы
            }

            // Нормализация координат для YOLO (от 0 до 1)
            double xCenter = (bbox.getX() + bbox.getWidth() / 2) / RENDER_SIZE;
            double yCenter = (bbox.getY() + bbox.getHeight() / 2) / RENDER_SIZE;
            double width = bbox.getWidth() / RENDER_SIZE;
            double height = bbox.getHeight() / RENDER_SIZE;

            // Формат: class_id x_center y_center width height
            yoloAnnotation.append(String.format("%d %.6f %.6f %.6f %.6f\n",
                    classId, xCenter, yCenter, width, height));
        }

        // Сохраняем в файл с тем же именем, но с расширением .txt
        String filename = "captcha_" + index + ".txt";
        Files.write(Paths.get(outputDir.getPath(), filename),
                yoloAnnotation.toString().getBytes());
    }

    private static void drawRandomCurve(Graphics2D g, int size) {
        int x1 = random.nextInt(size / 2);
        int y1 = random.nextInt(size);
        int ctrlx1 = random.nextInt(size);
        int ctrly1 = random.nextInt(size);
        int ctrlx2 = random.nextInt(size);
        int ctrly2 = random.nextInt(size);
        int x2 = size / 2 + random.nextInt(size / 2);
        int y2 = random.nextInt(size);

        CubicCurve2D curve = new CubicCurve2D.Float(x1, y1, ctrlx1, ctrly1, ctrlx2, ctrly2, x2, y2);
        g.draw(curve);
    }

    private static Color getRandomColor(int min, int max) {
        int r = min + random.nextInt(max - min + 1);
        int g = min + random.nextInt(max - min + 1);
        int b = min + random.nextInt(max - min + 1);
        return new Color(r, g, b);
    }

    private static String generateRandomText() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < LENGTH; i++) {
            sb.append(CHARACTERS.charAt(random.nextInt(CHARACTERS.length())));
        }
        return sb.toString();
    }
}