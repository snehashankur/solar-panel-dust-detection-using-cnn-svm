# Solar Panel Dust Analysis System

This is an AI-powered solar panel dust detection and analytics dashboard that analyzes uploaded images to determine dust levels and provide cleaning recommendations.

## Issues Fixed

The following upload field errors have been resolved:

1. **Type Error in `secure_filename`**: Fixed the issue where `file.filename` could be `None` by adding proper null checks.
2. **Model Loading Errors**: Added fallback mode when ML models are not available, preventing application crashes.
3. **File Cleanup Issues**: Improved file management to prevent disk space issues and ensure proper cleanup.
4. **Error Handling**: Enhanced error handling throughout the upload process with better user feedback.
5. **API Key Validation**: Added checks for missing API keys to prevent crashes.

## Features

- **Image Upload**: Drag & drop or click to upload solar panel images
- **AI Analysis**: Uses VGG16 + SVM for dust level prediction
- **Fallback Mode**: Works even without ML models (uses random predictions)
- **Real-time Analytics**: Dashboard with charts and metrics
- **Multi-language Support**: English, Spanish, Arabic
- **Environmental Impact**: CO2 savings and efficiency calculations
- **Financial Analytics**: ROI and cost analysis
- **IoT Integration**: Mock sensor data
- **Multi-site Management**: Manage multiple solar panel locations

## Installation

1. **Install Dependencies**:
   ```bash
   pip install -r requirements.txt
   ```

2. **Set up Environment Variables** (optional):
   Create a `.env` file in the root directory:
   ```
   FLASK_SECRET_KEY=your-secret-key-here
   GEMINI_API_KEY=your-gemini-api-key-here
   ```

3. **Model Files** (optional):
   Place your trained models in the `Models/` directory:
   - `svm_classifier.pkl`
   - `scaler.pkl`
   
   If models are not available, the app will run in fallback mode.

## Running the Application

1. **Start the Flask server**:
   ```bash
   python app.py
   ```

2. **Access the application**:
   - Main dashboard: http://localhost:5000
   - Test upload page: http://localhost:5000/test

## Usage

1. **Upload an Image**: Use the drag & drop area or click to select a solar panel image
2. **Analysis**: The system will analyze the image and provide:
   - Dustiness percentage
   - Confidence level
   - Dust pattern analysis (if Gemini API is available)
   - Cleaning recommendations
3. **View Results**: Results are displayed in the dashboard with charts and analytics

## File Structure

```
├── app.py                 # Main Flask application
├── requirements.txt       # Python dependencies
├── README.md             # This file
├── Models/               # ML model files (optional)
│   ├── svm_classifier.pkl
│   └── scaler.pkl
├── static/               # Static files
│   ├── css/
│   ├── js/
│   ├── images/
│   └── uploads/          # Uploaded images (auto-cleaned)
└── templates/            # HTML templates
    ├── index.html        # Main dashboard
    └── test_upload.html  # Simple test page
```

## Troubleshooting

### Common Issues

1. **"Models not loaded" Error**:
   - This is normal if model files are missing
   - The app will run in fallback mode with random predictions
   - Add your trained models to the `Models/` directory

2. **"GEMINI_API_KEY not found" Warning**:
   - This is normal if the API key is not set
   - Dust pattern analysis will use fallback text
   - Add your Gemini API key to the `.env` file

3. **Upload Fails**:
   - Check file format (PNG, JPG, JPEG only)
   - Ensure file size is under 8MB
   - Check server logs for detailed error messages

4. **TensorFlow Import Errors**:
   - Install TensorFlow: `pip install tensorflow`
   - For GPU support: `pip install tensorflow-gpu`

### Logs

The application logs all activities. Check the console output for:
- Model loading status
- Upload processing details
- Error messages
- File cleanup operations

## API Endpoints

- `POST /analyze` - Upload and analyze image
- `GET /health` - Health check
- `POST /get_analytics` - Get analytics data
- `POST /get_environmental_data` - Environmental impact data
- `POST /get_financial_data` - Financial metrics
- `GET /get_iot_data` - IoT sensor data
- `GET /get_multisite_data` - Multi-site management data

## Development

The application is built with:
- **Backend**: Flask, TensorFlow, scikit-learn
- **Frontend**: HTML5, CSS3, JavaScript, Tailwind CSS
- **AI**: VGG16 + SVM for image classification
- **APIs**: Google Gemini for advanced analysis

## License

This project is for educational and demonstration purposes. 