from ultralytics import YOLO
import cv2

model = YOLO('runs/detect/train/weights/best.pt')

image_path = 'test.png'
results = model.predict(image_path, conf=0.5)

recognized_text = ''
for box in results[0].boxes:
    cls_id = int(box.cls)
    char = model.names[cls_id]
    recognized_text += char

print("Распознанный текст:", recognized_text)

annotated_image = results[0].plot()


output_path = 'annotated_' + image_path
cv2.imwrite(output_path, annotated_image)
print(f"Размеченное изображение сохранено как: {output_path}")