import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer, { FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ensure upload directory exists safely
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Configure multer storage with original name tracking
const storage = multer.diskStorage({
    destination: (req: Request, file: Express.Multer.File, cb) => {
        cb(null, uploadDir);
    },
    filename: (req: Request, file: Express.Multer.File, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

// Enforce allowed file types (PDFs and Images)
const fileFilter = (req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    const allowedMimeTypes = [
        'application/pdf', 
        'text/plain', 
        'image/png', 
        'image/jpeg', 
        'image/jpg'
    ];
    
    if (allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error('Invalid file format. Only PDF, TXT, PNG, and JPEG are accepted.'));
    }
};

const upload = multer({ storage, fileFilter });

app.get('/', (req: Request, res: Response) => {
    res.json({ message: 'BEL Compliance Matrix API is running successfully!' });
});

app.post('/api/process', upload.fields([
    { name: 'specDoc', maxCount: 1 },
    { name: 'complianceDocs', maxCount: 1 }
]), (req: Request, res: Response): any => {
    const files = req.files as { [fieldname: string]: Express.Multer.File[] };

    if (!files || !files.specDoc || !files.complianceDocs) {
        return res.status(400).json({ error: 'Both Specification document and Vendor compliance document are required.' });
    }

    const specPath = files.specDoc[0].path;
    const vendorPath = files.complianceDocs[0].path;

    const pythonExecutable = path.join(__dirname, '../venv/Scripts/python.exe');
    const scriptPath = path.join(__dirname, '../engine/parser.py');
    const finalPythonCmd = fs.existsSync(pythonExecutable) ? pythonExecutable : 'python';

    // Pass both file paths as arguments to parser.py
    const pythonProcess = spawn(finalPythonCmd, [scriptPath, specPath, vendorPath]);

    let dataString = '';
    let errorString = '';

    pythonProcess.stdout.on('data', (data) => {
        const chunk = data.toString();
        console.log(`[Python Out]: ${chunk}`); 
        dataString += chunk;                    
    });

    pythonProcess.stderr.on('data', (data) => {
        const chunk = data.toString();
        console.error(`Python Engine Error: ${chunk}`);
        errorString += chunk;
    });

    pythonProcess.on('close', (code) => {
        // Cleanup temp files safely
        try {
            if (fs.existsSync(specPath)) fs.unlinkSync(specPath);
            if (fs.existsSync(vendorPath)) fs.unlinkSync(vendorPath);
        } catch (cleanupError) {
            console.error("Failed to delete temp files:", cleanupError);
        }

        if (code !== 0) {
            try {
                const parsedError = JSON.parse(dataString);
                return res.status(500).json(parsedError);
            } catch (parseError) {
                return res.status(500).json({ 
                    error: 'AI processing failed natively.', 
                    details: errorString || dataString || "No output provided by Python." 
                });
            }
        }

        try {
            const parsedData = JSON.parse(dataString);
            return res.json(parsedData); 
        } catch (e) {
            return res.status(500).json({ error: 'Failed to parse engine output.', details: dataString });
        }
    });
});

app.listen(PORT, () => {
    console.log(`Matrix Server running offline on http://localhost:${PORT}`);
});