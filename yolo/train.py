from ultralytics import YOLO
import torch

model = YOLO('yolov8n.pt')  # или 'yolov8n-seg.pt' для сегментации

if __name__ == '__main__':
    results = model.train(
        data='captcha_dataset.yaml',
        epochs=100,
        imgsz=128,
        batch=16, 
        device=0, 
        workers=4,
        optimizer='AdamW',
        lr0=0.001,
        augment=True
    )