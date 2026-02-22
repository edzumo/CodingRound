import express from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  app.use(express.json());

  // API Routes
  const RESULTS_FILE = path.join(__dirname, 'student_results.csv');
  const QUESTIONS_FILE = path.join(__dirname, 'questions.json');

  // Default questions data
  const defaultQuestions = [
    {
      id: '1',
      title: 'Two Sum',
      difficulty: 'Easy',
      description: `Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.\nYou may assume that each input would have exactly one solution, and you may not use the same element twice.\nReturn the indices in ascending order.`,
      functionName: 'twoSum',
      starterCode: `function twoSum(nums, target) {\n  // Write your code here\n  \n}`,
      testCases: [
        { input: [[2, 7, 11, 15], 9], expected: [0, 1] },
        { input: [[3, 2, 4], 6], expected: [1, 2] },
        { input: [[3, 3], 6], expected: [0, 1] }
      ]
    },
    {
      id: '2',
      title: 'Palindrome Number',
      difficulty: 'Easy',
      description: `Given an integer x, return true if x is a palindrome, and false otherwise.`,
      functionName: 'isPalindrome',
      starterCode: `function isPalindrome(x) {\n  // Write your code here\n  \n}`,
      testCases: [
        { input: [121], expected: true },
        { input: [-121], expected: false },
        { input: [10], expected: false }
      ]
    },
    {
      id: '3',
      title: 'Reverse String',
      difficulty: 'Easy',
      description: `Write a function that reverses a string. The input string is given as an array of characters s.\nYou must do this by modifying the input array in-place with O(1) extra memory.`,
      functionName: 'reverseString',
      starterCode: `function reverseString(s) {\n  // Write your code here\n  // s is an array of characters\n  return s;\n}`,
      testCases: [
        { input: [["h","e","l","l","o"]], expected: ["o","l","l","e","h"] },
        { input: [["H","a","n","n","a","h"]], expected: ["h","a","n","n","a","H"] }
      ]
    }
  ];

  // Ensure CSV exists with headers
  if (!fs.existsSync(RESULTS_FILE)) {
    fs.writeFileSync(RESULTS_FILE, 'Timestamp,StudentName,ProblemID,Status,Runtime(ms),CodeLength\n');
  }

  // Ensure Questions file exists
  if (!fs.existsSync(QUESTIONS_FILE)) {
    fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(defaultQuestions, null, 2));
  }

  app.get('/api/questions', (req, res) => {
    if (fs.existsSync(QUESTIONS_FILE)) {
      const data = fs.readFileSync(QUESTIONS_FILE, 'utf-8');
      res.json(JSON.parse(data));
    } else {
      res.json([]);
    }
  });

  app.post('/api/questions', (req, res) => {
    try {
      const newQuestion = req.body;
      let questions = [];
      if (fs.existsSync(QUESTIONS_FILE)) {
        questions = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf-8'));
      }
      
      // Generate ID if not provided
      if (!newQuestion.id) {
        newQuestion.id = (questions.length + 1).toString();
      }
      
      questions.push(newQuestion);
      fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(questions, null, 2));
      res.json({ success: true, question: newQuestion });
    } catch (err) {
      console.error('Error saving question:', err);
      res.status(500).json({ error: 'Failed to save question' });
    }
  });

  app.delete('/api/questions/:id', (req, res) => {
    try {
      const { id } = req.params;
      if (fs.existsSync(QUESTIONS_FILE)) {
        let questions = JSON.parse(fs.readFileSync(QUESTIONS_FILE, 'utf-8'));
        questions = questions.filter(q => q.id !== id);
        fs.writeFileSync(QUESTIONS_FILE, JSON.stringify(questions, null, 2));
        res.json({ success: true });
      } else {
        res.status(404).json({ error: 'Questions file not found' });
      }
    } catch (err) {
      console.error('Error deleting question:', err);
      res.status(500).json({ error: 'Failed to delete question' });
    }
  });

  app.post('/api/submit', (req, res) => {
    const { studentName, problemId, status, runtime, codeLength } = req.body;
    const timestamp = new Date().toISOString();
    
    // Escape fields for CSV
    const row = [
      timestamp,
      `"${studentName.replace(/"/g, '""')}"`,
      problemId,
      status,
      runtime,
      codeLength
    ].join(',') + '\n';

    fs.appendFile(RESULTS_FILE, row, (err) => {
      if (err) {
        console.error('Error writing to CSV:', err);
        return res.status(500).json({ error: 'Failed to save result' });
      }
      res.json({ success: true });
    });
  });

  app.get('/api/results', (req, res) => {
    if (fs.existsSync(RESULTS_FILE)) {
        res.sendFile(RESULTS_FILE);
    } else {
        res.status(404).send('No results yet');
    }
  });

  app.get('/api/results-json', (req, res) => {
    if (fs.existsSync(RESULTS_FILE)) {
      const content = fs.readFileSync(RESULTS_FILE, 'utf-8');
      const lines = content.trim().split('\n');
      const headers = lines[0].split(',');
      
      const results = lines.slice(1).map(line => {
        // Simple CSV parse handling quotes
        const values = [];
        let inQuote = false;
        let currentValue = '';
        
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (char === '"') {
            inQuote = !inQuote;
          } else if (char === ',' && !inQuote) {
            values.push(currentValue);
            currentValue = '';
          } else {
            currentValue += char;
          }
        }
        values.push(currentValue);
        
        // Map to object
        return {
          timestamp: values[0],
          studentName: values[1]?.replace(/^"|"$/g, '').replace(/""/g, '"'),
          problemId: values[2],
          status: values[3],
          runtime: values[4],
          codeLength: values[5]
        };
      });
      
      res.json(results);
    } else {
      res.json([]);
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Production static file serving (if we were building for prod)
    app.use(express.static(path.resolve(__dirname, 'dist')));
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
