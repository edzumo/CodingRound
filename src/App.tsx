import React, { useState, useEffect } from 'react';
import Editor from 'react-simple-code-editor';
import { highlight, languages } from 'prismjs';
import 'prismjs/components/prism-javascript';
import 'prismjs/themes/prism-dark.css';
import { Question, TestCase } from './questions';
import { Play, CheckCircle, XCircle, Clock, Database, ChevronRight, Save, Plus, BarChart2, Users, ArrowLeft, Trash2 } from 'lucide-react';
import './editor.css';

interface TestResult {
  passed: boolean;
  input: string;
  expected: string;
  actual: string;
  error?: string;
}

interface StudentResult {
  timestamp: string;
  studentName: string;
  problemId: string;
  status: string;
  runtime: string;
  codeLength: string;
}

export default function App() {
  const [studentName, setStudentName] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);
  const [code, setCode] = useState('');
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [executionTime, setExecutionTime] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionStatus, setSubmissionStatus] = useState<'idle' | 'success' | 'error'>('idle');
  
  // Teacher Mode State
  const [isTeacherMode, setIsTeacherMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'create' | 'analytics'>('create');
  const [analyticsData, setAnalyticsData] = useState<StudentResult[]>([]);
  
  // New Question Form State
  const [newQuestion, setNewQuestion] = useState<Partial<Question>>({
    difficulty: 'Easy',
    testCases: [{ input: [], expected: null }]
  });

  useEffect(() => {
    fetchQuestions();
  }, []);

  const fetchQuestions = async () => {
    try {
      const res = await fetch('/api/questions');
      const data = await res.json();
      setQuestions(data);
    } catch (err) {
      console.error('Failed to fetch questions', err);
    }
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch('/api/results-json');
      const data = await res.json();
      setAnalyticsData(data);
    } catch (err) {
      console.error('Failed to fetch analytics', err);
    }
  };

  useEffect(() => {
    if (isTeacherMode && activeTab === 'analytics') {
      fetchAnalytics();
    }
  }, [isTeacherMode, activeTab]);

  useEffect(() => {
    if (selectedQuestion) {
      setCode(selectedQuestion.starterCode);
      setResults(null);
      setExecutionTime(null);
      setSubmissionStatus('idle');
    }
  }, [selectedQuestion]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (studentName.trim()) {
      if (studentName.toLowerCase() === 'teacher') {
        setIsTeacherMode(true);
      }
      setIsLoggedIn(true);
    }
  };

  const handleAddTestCase = () => {
    setNewQuestion(prev => ({
      ...prev,
      testCases: [...(prev.testCases || []), { input: [], expected: null }]
    }));
  };

  const handleRemoveTestCase = (index: number) => {
    setNewQuestion(prev => ({
      ...prev,
      testCases: prev.testCases?.filter((_, i) => i !== index)
    }));
  };

  const handleTestCaseChange = (index: number, field: 'input' | 'expected', value: string) => {
    try {
      // Try to parse JSON for validation, but store string temporarily if needed? 
      // Actually, let's just store the raw value and parse it on submit
      // But the interface expects any[], so we need to be careful.
      // For the UI form, let's assume the user types valid JSON.
      
      const updatedTestCases = [...(newQuestion.testCases || [])];
      
      // We'll store it as parsed JSON if possible, or keep as is?
      // The interface says input: any[]. 
      // Let's parse it immediately.
      let parsedValue = value;
      try {
        parsedValue = JSON.parse(value);
      } catch (e) {
        // If it's not valid JSON yet, we might have an issue updating the state if strict typed.
        // But for input fields we usually need a string representation.
        // Let's change the approach: The form should maintain string state, and convert to object on submit.
      }

      // Hack: we'll store it as is in a separate local state or just cast it
      updatedTestCases[index] = { 
        ...updatedTestCases[index], 
        [field]: parsedValue 
      };
      
      setNewQuestion(prev => ({ ...prev, testCases: updatedTestCases }));
    } catch (e) {
      console.error(e);
    }
  };

  const saveQuestion = async () => {
    if (!newQuestion.title || !newQuestion.functionName) {
      alert('Please fill in required fields');
      return;
    }

    try {
      const res = await fetch('/api/questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newQuestion)
      });
      
      if (res.ok) {
        alert('Question saved!');
        setNewQuestion({ difficulty: 'Easy', testCases: [{ input: [], expected: null }] });
        fetchQuestions();
      } else {
        alert('Failed to save question');
      }
    } catch (e) {
      console.error(e);
      alert('Error saving question');
    }
  };

  const runTests = async () => {
    if (!selectedQuestion) return;

    setResults(null);
    setExecutionTime(null);
    setSubmissionStatus('idle');

    const testResults: TestResult[] = [];
    let allPassed = true;
    let startTime = performance.now();

    try {
      const userFunction = new Function(`return ${code}`)();

      for (const testCase of selectedQuestion.testCases) {
        try {
          const inputs = JSON.parse(JSON.stringify(testCase.input));
          const result = userFunction(...inputs);
          const isMatch = JSON.stringify(result) === JSON.stringify(testCase.expected);
          
          if (!isMatch) allPassed = false;

          testResults.push({
            passed: isMatch,
            input: JSON.stringify(testCase.input),
            expected: JSON.stringify(testCase.expected),
            actual: JSON.stringify(result)
          });
        } catch (err: any) {
          allPassed = false;
          testResults.push({
            passed: false,
            input: JSON.stringify(testCase.input),
            expected: JSON.stringify(testCase.expected),
            actual: 'Error',
            error: err.message
          });
        }
      }
    } catch (err: any) {
      allPassed = false;
      testResults.push({
        passed: false,
        input: 'Compilation',
        expected: '-',
        actual: 'Error',
        error: err.message
      });
    }

    const endTime = performance.now();
    const runtime = Math.round((endTime - startTime) * 100) / 100;

    setResults(testResults);
    setExecutionTime(runtime);

    if (!isTeacherMode) {
      submitResult(allPassed, runtime);
    }
  };

  const submitResult = async (passed: boolean, runtime: number) => {
    if (!selectedQuestion) return;
    setIsSubmitting(true);
    try {
      const response = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName,
          problemId: selectedQuestion.id,
          status: passed ? 'Passed' : 'Failed',
          runtime,
          codeLength: code.length
        })
      });
      
      if (response.ok) {
        setSubmissionStatus('success');
      } else {
        setSubmissionStatus('error');
      }
    } catch (e) {
      console.error(e);
      setSubmissionStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render Teacher Dashboard
  if (isLoggedIn && isTeacherMode && !selectedQuestion) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex flex-col">
        <header className="h-16 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-bold text-indigo-400">Teacher Dashboard</h1>
            <span className="text-xs bg-slate-800 px-2 py-1 rounded text-slate-400">Admin Mode</span>
          </div>
          <div className="flex gap-4">
            <button onClick={() => setIsTeacherMode(false)} className="text-slate-400 hover:text-white text-sm">
              Switch to Student View
            </button>
            <button onClick={() => setIsLoggedIn(false)} className="text-slate-400 hover:text-white text-sm">
              Logout
            </button>
          </div>
        </header>

        <div className="flex flex-1 overflow-hidden">
          {/* Sidebar */}
          <div className="w-64 bg-slate-900 border-r border-slate-800 p-4 space-y-2">
            <button
              onClick={() => setActiveTab('create')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${activeTab === 'create' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <Plus size={18} /> Create Question
            </button>
            <button
              onClick={() => setActiveTab('analytics')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition ${activeTab === 'analytics' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800'}`}
            >
              <BarChart2 size={18} /> Class Analytics
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-8 bg-slate-950">
            {activeTab === 'create' ? (
              <div className="max-w-3xl mx-auto space-y-6">
                <h2 className="text-2xl font-bold mb-6">Create New Problem</h2>
                
                <div className="grid gap-6 bg-slate-900 p-6 rounded-xl border border-slate-800">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1">Title</label>
                      <input
                        className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-indigo-500 outline-none"
                        value={newQuestion.title || ''}
                        onChange={e => setNewQuestion({...newQuestion, title: e.target.value})}
                        placeholder="e.g. Binary Search"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-400 mb-1">Difficulty</label>
                      <select
                        className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-indigo-500 outline-none"
                        value={newQuestion.difficulty}
                        onChange={e => setNewQuestion({...newQuestion, difficulty: e.target.value as any})}
                      >
                        <option>Easy</option>
                        <option>Medium</option>
                        <option>Hard</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">Function Name</label>
                    <input
                      className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-indigo-500 outline-none font-mono"
                      value={newQuestion.functionName || ''}
                      onChange={e => setNewQuestion({...newQuestion, functionName: e.target.value})}
                      placeholder="e.g. binarySearch"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">Description</label>
                    <textarea
                      className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-white focus:border-indigo-500 outline-none h-32"
                      value={newQuestion.description || ''}
                      onChange={e => setNewQuestion({...newQuestion, description: e.target.value})}
                      placeholder="Problem description..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-400 mb-1">Starter Code</label>
                    <Editor
                      value={newQuestion.starterCode || ''}
                      onValueChange={code => setNewQuestion({...newQuestion, starterCode: code})}
                      highlight={code => highlight(code, languages.javascript, 'javascript')}
                      padding={10}
                      className="font-mono text-sm bg-slate-950 border border-slate-700 rounded min-h-[100px]"
                      style={{ fontFamily: '"Fira Code", monospace', fontSize: 14 }}
                    />
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-2">
                      <label className="block text-sm font-medium text-slate-400">Test Cases</label>
                      <button onClick={handleAddTestCase} className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center gap-1">
                        <Plus size={14} /> Add Case
                      </button>
                    </div>
                    <div className="space-y-3">
                      {newQuestion.testCases?.map((tc, i) => (
                        <div key={i} className="flex gap-3 items-start bg-slate-950 p-3 rounded border border-slate-800">
                          <div className="flex-1">
                            <label className="text-xs text-slate-500 mb-1 block">Input (JSON Array)</label>
                            <input
                              className="w-full bg-slate-900 border border-slate-700 rounded p-1 text-xs font-mono text-white"
                              placeholder="[1, 2]"
                              defaultValue={JSON.stringify(tc.input)}
                              onBlur={e => handleTestCaseChange(i, 'input', e.target.value)}
                            />
                          </div>
                          <div className="flex-1">
                            <label className="text-xs text-slate-500 mb-1 block">Expected Output (JSON)</label>
                            <input
                              className="w-full bg-slate-900 border border-slate-700 rounded p-1 text-xs font-mono text-white"
                              placeholder="3"
                              defaultValue={JSON.stringify(tc.expected)}
                              onBlur={e => handleTestCaseChange(i, 'expected', e.target.value)}
                            />
                          </div>
                          <button onClick={() => handleRemoveTestCase(i)} className="mt-5 text-rose-500 hover:text-rose-400">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={saveQuestion}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-lg transition"
                  >
                    Save Question
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-5xl mx-auto">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-2xl font-bold">Class Analytics</h2>
                  <a href="/api/results" target="_blank" className="text-sm bg-slate-800 hover:bg-slate-700 px-3 py-2 rounded text-white flex items-center gap-2">
                    <Database size={16} /> Download CSV
                  </a>
                </div>

                <div className="grid grid-cols-3 gap-4 mb-8">
                  <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                    <div className="text-slate-400 text-sm mb-1">Total Submissions</div>
                    <div className="text-3xl font-bold text-white">{analyticsData.length}</div>
                  </div>
                  <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                    <div className="text-slate-400 text-sm mb-1">Pass Rate</div>
                    <div className="text-3xl font-bold text-emerald-400">
                      {analyticsData.length > 0 
                        ? Math.round((analyticsData.filter(r => r.status === 'Passed').length / analyticsData.length) * 100) 
                        : 0}%
                    </div>
                  </div>
                  <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                    <div className="text-slate-400 text-sm mb-1">Active Students</div>
                    <div className="text-3xl font-bold text-indigo-400">
                      {new Set(analyticsData.map(r => r.studentName)).size}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-800 text-slate-400 uppercase text-xs">
                      <tr>
                        <th className="px-6 py-3">Time</th>
                        <th className="px-6 py-3">Student</th>
                        <th className="px-6 py-3">Problem ID</th>
                        <th className="px-6 py-3">Status</th>
                        <th className="px-6 py-3">Runtime</th>
                        <th className="px-6 py-3">Length</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {analyticsData.slice().reverse().map((row, i) => (
                        <tr key={i} className="hover:bg-slate-800/50">
                          <td className="px-6 py-3 text-slate-500">{new Date(row.timestamp).toLocaleTimeString()}</td>
                          <td className="px-6 py-3 font-medium text-white">{row.studentName}</td>
                          <td className="px-6 py-3 text-slate-300">{row.problemId}</td>
                          <td className="px-6 py-3">
                            <span className={`px-2 py-1 rounded-full text-xs ${
                              row.status === 'Passed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                            }`}>
                              {row.status}
                            </span>
                          </td>
                          <td className="px-6 py-3 text-slate-300 font-mono">{row.runtime}ms</td>
                          <td className="px-6 py-3 text-slate-500">{row.codeLength} chars</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
        <div className="bg-slate-800 p-8 rounded-xl shadow-2xl w-full max-w-md border border-slate-700">
          <h1 className="text-3xl font-bold text-white mb-2 text-center">CodePractice</h1>
          <p className="text-slate-400 text-center mb-8">Enter your name to start practicing</p>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-4 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition"
                placeholder="John Doe (or 'teacher' for admin)"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2 px-4 rounded-lg transition duration-200"
            >
              Start Coding
            </button>
          </form>
          <div className="mt-6 text-center">
            <p className="text-xs text-slate-600">Tip: Enter "teacher" to access admin panel</p>
          </div>
        </div>
      </div>
    );
  }

  const deleteQuestion = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Are you sure you want to delete this question?')) return;
    
    try {
      const res = await fetch(`/api/questions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchQuestions();
      } else {
        alert('Failed to delete question');
      }
    } catch (err) {
      console.error(err);
    }
  };

  if (!selectedQuestion) {
    return (
      <div className="min-h-screen bg-slate-900 text-white p-6">
        <header className="flex justify-between items-center mb-8 max-w-5xl mx-auto">
          <div>
            <h1 className="text-2xl font-bold">Problems</h1>
            <p className="text-slate-400">Welcome, {studentName}</p>
          </div>
          <div className="flex gap-4">
            {isTeacherMode && (
              <button 
                onClick={() => setSelectedQuestion(null)} // Already null, but ensures state
                className="text-sm bg-indigo-600 hover:bg-indigo-700 px-3 py-2 rounded text-white"
              >
                Dashboard
              </button>
            )}
            <button 
              onClick={() => setIsLoggedIn(false)}
              className="text-sm text-slate-400 hover:text-white"
            >
              Logout
            </button>
          </div>
        </header>
        
        <div className="max-w-5xl mx-auto grid gap-4">
          {questions.map(q => (
            <div 
              key={q.id}
              onClick={() => setSelectedQuestion(q)}
              className="bg-slate-800 p-6 rounded-xl border border-slate-700 hover:border-indigo-500 cursor-pointer transition group relative"
            >
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="text-xl font-semibold group-hover:text-indigo-400 transition">{q.id}. {q.title}</h3>
                  <span className={`inline-block mt-2 px-2 py-1 text-xs rounded-full ${
                    q.difficulty === 'Easy' ? 'bg-emerald-500/20 text-emerald-400' :
                    q.difficulty === 'Medium' ? 'bg-amber-500/20 text-amber-400' :
                    'bg-rose-500/20 text-rose-400'
                  }`}>
                    {q.difficulty}
                  </span>
                </div>
                <div className="flex items-center gap-4">
                  {isTeacherMode && (
                    <button
                      onClick={(e) => deleteQuestion(e, q.id)}
                      className="text-slate-500 hover:text-rose-500 transition p-2"
                      title="Delete Question"
                    >
                      <Trash2 size={18} />
                    </button>
                  )}
                  <ChevronRight className="text-slate-500 group-hover:text-indigo-400" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-slate-950 text-white overflow-hidden">
      {/* Header */}
      <header className="h-14 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-4">
          <button 
            onClick={() => setSelectedQuestion(null)}
            className="text-slate-400 hover:text-white flex items-center gap-1 text-sm font-medium"
          >
            ← Problems
          </button>
          <div className="h-4 w-px bg-slate-700"></div>
          <h2 className="font-semibold">{selectedQuestion.id}. {selectedQuestion.title}</h2>
        </div>
        <div className="flex items-center gap-4">
           <div className="text-xs text-slate-500">
              User: <span className="text-slate-300">{studentName}</span>
           </div>
           <button
            onClick={() => setCode(selectedQuestion.starterCode)}
            className="text-slate-500 hover:text-white text-xs px-3 py-1.5 rounded border border-slate-700 hover:border-slate-500 transition"
          >
            Reset
          </button>
           <button
            onClick={runTests}
            disabled={isSubmitting}
            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-md text-sm font-medium flex items-center gap-2 transition disabled:opacity-50"
          >
            <Play size={16} /> Run Code
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Panel: Description */}
        <div className="w-1/3 border-r border-slate-800 bg-slate-900/50 overflow-y-auto p-6">
          <h3 className="text-lg font-semibold mb-4 text-slate-200">Description</h3>
          <div className="prose prose-invert prose-sm max-w-none text-slate-300 whitespace-pre-wrap font-sans">
            {selectedQuestion.description}
          </div>
          
          <div className="mt-8">
            <h4 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-3">Examples</h4>
            <div className="space-y-4">
              {selectedQuestion.testCases.slice(0, 2).map((tc, i) => (
                <div key={i} className="bg-slate-950 rounded-lg p-3 border border-slate-800 font-mono text-xs">
                  <div className="mb-1"><span className="text-slate-500">Input:</span> <span className="text-slate-300">{JSON.stringify(tc.input)}</span></div>
                  <div><span className="text-slate-500">Output:</span> <span className="text-slate-300">{JSON.stringify(tc.expected)}</span></div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Panel: Editor & Results */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Editor */}
          <div className="flex-1 overflow-auto bg-[#1e1e1e] relative">
            <Editor
              value={code}
              onValueChange={code => setCode(code)}
              highlight={code => highlight(code, languages.javascript, 'javascript')}
              padding={24}
              className="font-mono text-sm min-h-full"
              style={{
                fontFamily: '"Fira Code", "Fira Mono", monospace',
                fontSize: 14,
                backgroundColor: '#1e1e1e',
                color: '#d4d4d4',
              }}
              textareaClassName="focus:outline-none"
            />
          </div>

          {/* Results Panel */}
          <div className="h-1/3 bg-slate-900 border-t border-slate-800 flex flex-col">
            <div className="h-10 bg-slate-800/50 border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">Test Results</span>
              {executionTime !== null && (
                <div className="flex items-center gap-4 text-xs">
                   <span className="flex items-center gap-1.5 text-slate-400">
                    <Clock size={14} /> {executionTime}ms
                  </span>
                  {submissionStatus === 'success' && (
                    <span className="flex items-center gap-1.5 text-emerald-400">
                      <Save size={14} /> Saved
                    </span>
                  )}
                </div>
              )}
            </div>
            
            <div className="flex-1 overflow-y-auto p-4">
              {!results ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500">
                  <Play size={32} className="mb-2 opacity-20" />
                  <p className="text-sm">Run your code to see results</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {results.map((res, idx) => (
                    <div key={idx} className={`p-3 rounded-lg border ${res.passed ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-rose-500/5 border-rose-500/20'}`}>
                      <div className="flex items-start gap-3">
                        {res.passed ? (
                          <CheckCircle className="text-emerald-500 shrink-0 mt-0.5" size={16} />
                        ) : (
                          <XCircle className="text-rose-500 shrink-0 mt-0.5" size={16} />
                        )}
                        <div className="flex-1 min-w-0 grid gap-1 text-xs font-mono">
                          <div className="flex gap-2">
                            <span className="text-slate-500 w-16">Input:</span>
                            <span className="text-slate-300 truncate">{res.input}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-slate-500 w-16">Expected:</span>
                            <span className="text-slate-300">{res.expected}</span>
                          </div>
                          <div className="flex gap-2">
                            <span className="text-slate-500 w-16">Actual:</span>
                            <span className={`${res.passed ? 'text-slate-300' : 'text-rose-400'}`}>{res.actual}</span>
                          </div>
                          {res.error && (
                            <div className="mt-1 text-rose-400 bg-rose-950/30 p-2 rounded border border-rose-500/20">
                              {res.error}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  
                  {results.every(r => r.passed) && (
                    <div className="text-center py-4">
                      <div className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-500/10 text-emerald-400 rounded-full text-sm font-medium border border-emerald-500/20">
                        <CheckCircle size={16} />
                        All Test Cases Passed!
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
