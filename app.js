let uploadedFileText = '';

// Tab switching
function switchTab(tab) {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(t => t.classList.remove('active'));

    if (tab === 'text') {
        document.querySelector('.tab:first-child').classList.add('active');
        document.getElementById('textInputTab').classList.remove('hidden');
        document.getElementById('fileInputTab').classList.add('hidden');
    } else {
        document.querySelector('.tab:last-child').classList.add('active');
        document.getElementById('textInputTab').classList.add('hidden');
        document.getElementById('fileInputTab').classList.remove('hidden');
    }
}

// File upload handler
async function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;

    const fileInfo = document.getElementById('fileInfo');
    fileInfo.innerHTML = `<p>📄 正在读取文件：${file.name}...</p>`;
    fileInfo.classList.remove('hidden');

    try {
        if (file.name.endsWith('.txt')) {
            uploadedFileText = await file.text();
        } else if (file.name.endsWith('.pdf')) {
            alert('PDF文件读取需要额外库，请先将PDF转换为文本或使用复制粘贴功能');
            return;
        } else if (file.name.endsWith('.doc') || file.name.endsWith('.docx')) {
            alert('Word文件读取需要额外库，请先将文档内容复制粘贴到文本框');
            return;
        }

        fileInfo.innerHTML = `<p>✅ 文件已加载：${file.name} (${(uploadedFileText.length / 1024).toFixed(1)} KB)</p>`;
    } catch (error) {
        alert('文件读取失败：' + error.message);
        fileInfo.classList.add('hidden');
    }
}

async function roastDocument() {
    // Get document text (from textarea or uploaded file)
    let documentText = '';
    const activeTab = document.querySelector('.tab.active').textContent;

    if (activeTab.includes('粘贴文本')) {
        documentText = document.getElementById('documentInput').value.trim();
    } else {
        documentText = uploadedFileText;
    }

    const apiKey = document.getElementById('apiKey').value.trim();
    const provider = document.getElementById('apiProvider').value;
    const roastStyle = document.getElementById('roastStyle').value;

    // Validation
    if (!documentText) {
        alert('请先输入或上传一份法律文件！📄');
        return;
    }

    if (!apiKey) {
        alert('请输入API密钥 🔑');
        return;
    }

    // Show loading
    document.querySelector('.upload-section').classList.add('hidden');
    document.getElementById('loadingSection').classList.remove('hidden');
    document.getElementById('resultsSection').classList.add('hidden');

    try {
        let result;

        if (provider === 'gemini') {
            result = await callGeminiAPI(apiKey, documentText, roastStyle);
        } else if (provider === 'groq') {
            result = await callGroqAPI(apiKey, documentText, roastStyle);
        } else {
            result = await callOpenAIAPI(apiKey, documentText, roastStyle);
        }

        // Display results
        displayResults(result);

    } catch (error) {
        console.error('Error:', error);
        alert(`出错了: ${error.message}\n\n请检查API密钥是否正确。`);
        resetApp();
    }
}

function getStylePrompt(style) {
    if (style === 'mild') {
        return '温和风格：用委婉、友好的语气指出问题，像一个善意提醒的朋友。';
    } else if (style === 'sharp') {
        return '犀利风格：用幽默、直白、略带讽刺的语气吐槽问题，毫不留情但有趣。';
    } else {
        return '专业风格：用严谨的法律术语和专业视角分析问题，像专业法律顾问。';
    }
}

async function callGeminiAPI(apiKey, documentText, roastStyle) {
    const stylePrompt = getStylePrompt(roastStyle);

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            contents: [{
                parts: [{
                    text: `你是一个资深法律AI助手。请${stylePrompt}

请仔细分析这份法律文件，并返回详细的JSON格式分析（必须是有效的JSON）：

{
  "grade": "A/B/C/D/F其中一个",
  "gradeSubtitle": "简短评价，比如'非常公平'或'危险文件'",
  "summary": "文件概要说明（100-150字），包括文件类型、主要内容、整体印象",
  "roast": "详细的吐槽分析（300-500字），分2-3段，深入指出这份文件的主要问题、套路和不合理之处",
  "clauses": [
    {
      "title": "条款名称（如'免责条款'、'隐私收集'等）",
      "text": "原文摘录（关键片段）",
      "risk": "low/medium/high",
      "analysis": "详细分析这条款的问题（80-120字）"
    }
  ],
  "redFlags": [
    {
      "title": "红旗标题",
      "description": "为什么这是个问题，可能的风险（60-100字）"
    }
  ],
  "verdict": "最终判决（80-120字），总结是否建议接受这份文件"
}

要求：
1. clauses数组至少包含5-8个重点条款
2. redFlags数组至少包含3-5个问题
3. 所有分析要具体、详细，不要泛泛而谈
4. 保持${stylePrompt}的风格

要分析的法律文件：

${documentText.substring(0, 8000)}`
                }]
            }],
            generationConfig: {
                temperature: 0.8,
                maxOutputTokens: 4096,
            }
        })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'API请求失败');
    }

    const data = await response.json();
    const text = data.candidates[0].content.parts[0].text;

    // Extract JSON from markdown code blocks if present
    let jsonText = text;
    if (text.includes('```json')) {
        jsonText = text.match(/```json\n([\s\S]*?)\n```/)[1];
    } else if (text.includes('```')) {
        jsonText = text.match(/```\n([\s\S]*?)\n```/)[1];
    }

    return JSON.parse(jsonText);
}

async function callGroqAPI(apiKey, documentText, roastStyle) {
    const stylePrompt = getStylePrompt(roastStyle);

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: 'llama-3.3-70b-versatile',
            messages: [
                {
                    role: 'system',
                    content: `你是资深法律AI。${stylePrompt} 返回详细JSON：
{
  "grade": "A/B/C/D/F",
  "gradeSubtitle": "评价",
  "summary": "概要150字",
  "roast": "吐槽500字",
  "clauses": [{"title": "名称", "text": "原文", "risk": "low/medium/high", "analysis": "分析120字"}],
  "redFlags": [{"title": "问题", "description": "说明100字"}],
  "verdict": "判决120字"
}
至少5个clauses和3个redFlags。`
                },
                {
                    role: 'user',
                    content: `分析这份法律文件：\n\n${documentText.substring(0, 8000)}`
                }
            ],
            temperature: 0.8,
            response_format: { type: "json_object" }
        })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'API请求失败');
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
}

async function callOpenAIAPI(apiKey, documentText, roastStyle) {
    const stylePrompt = getStylePrompt(roastStyle);

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
                {
                    role: 'system',
                    content: `你是资深法律AI。${stylePrompt} 返回详细JSON：
{
  "grade": "A/B/C/D/F",
  "gradeSubtitle": "评价",
  "summary": "概要150字",
  "roast": "吐槽500字",
  "clauses": [{"title": "名称", "text": "原文", "risk": "low/medium/high", "analysis": "分析120字"}],
  "redFlags": [{"title": "问题", "description": "说明100字"}],
  "verdict": "判决120字"
}
至少5个clauses和3个redFlags。`
                },
                {
                    role: 'user',
                    content: `分析这份法律文件：\n\n${documentText.substring(0, 8000)}`
                }
            ],
            temperature: 0.8,
            response_format: { type: "json_object" }
        })
    });

    if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error?.message || 'API请求失败');
    }

    const data = await response.json();
    return JSON.parse(data.choices[0].message.content);
}

function displayResults(result) {
    // Hide loading
    document.getElementById('loadingSection').classList.add('hidden');
    document.getElementById('resultsSection').classList.remove('hidden');

    // Set grade
    document.getElementById('gradeDisplay').textContent = result.grade;
    document.getElementById('gradeSubtitle').textContent = result.gradeSubtitle;

    // Set grade card color based on grade
    const gradeCard = document.querySelector('.grade-card');
    const gradeColors = {
        'A': 'linear-gradient(135deg, #6BCF7F, #4CAF50)',
        'B': 'linear-gradient(135deg, #FFD93D, #F9A825)',
        'C': 'linear-gradient(135deg, #FF9800, #FB8C00)',
        'D': 'linear-gradient(135deg, #FF6B6B, #F44336)',
        'F': 'linear-gradient(135deg, #8B0000, #DC143C)'
    };
    gradeCard.style.background = gradeColors[result.grade] || gradeColors['C'];

    // Set summary
    document.getElementById('summaryContent').textContent = result.summary || '未提供概要';

    // Set roast
    document.getElementById('roastContent').innerHTML = result.roast.replace(/\n/g, '<br><br>');

    // Set clauses
    const clausesHtml = (result.clauses || []).map(clause => {
        const riskClass = `risk-${clause.risk}`;
        const riskText = clause.risk === 'low' ? '低风险' : clause.risk === 'medium' ? '中风险' : '高风险';
        return `
            <div class="clause-item">
                <div class="clause-header">
                    <div class="clause-title">${clause.title}</div>
                    <div class="clause-risk ${riskClass}">${riskText}</div>
                </div>
                ${clause.text ? `<div class="clause-text">"${clause.text}"</div>` : ''}
                <div class="clause-analysis">${clause.analysis}</div>
            </div>
        `;
    }).join('');
    document.getElementById('clausesContent').innerHTML = clausesHtml || '<p style="opacity: 0.6;">未识别到重点条款</p>';

    // Set red flags
    const flagsHtml = (result.redFlags || []).map(flag => `
        <div class="flag-item">
            <div class="flag-title">🚩 ${flag.title}</div>
            <div class="flag-description">${flag.description}</div>
        </div>
    `).join('');
    document.getElementById('flagsContent').innerHTML = flagsHtml || '<p style="opacity: 0.6;">未发现明显问题</p>';

    // Set verdict
    document.getElementById('verdictContent').textContent = result.verdict;

    // Scroll to results
    document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth' });
}

function resetApp() {
    document.querySelector('.upload-section').classList.remove('hidden');
    document.getElementById('loadingSection').classList.add('hidden');
    document.getElementById('resultsSection').classList.add('hidden');
    document.getElementById('documentInput').value = '';
    uploadedFileText = '';
    document.getElementById('fileInfo').classList.add('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Update help text based on selected provider
document.addEventListener('DOMContentLoaded', () => {
    const providerSelect = document.getElementById('apiProvider');
    const helpText = document.getElementById('helpText');
    const apiKeyInput = document.getElementById('apiKey');

    providerSelect.addEventListener('change', () => {
        const provider = providerSelect.value;

        if (provider === 'gemini') {
            helpText.innerHTML = '💡 免费获取密钥：<a href="https://aistudio.google.com/app/apikey" target="_blank">Google Gemini API</a> (完全免费，无需信用卡)';
            apiKeyInput.placeholder = '输入 Gemini API 密钥';
        } else if (provider === 'groq') {
            helpText.innerHTML = '💡 免费获取密钥：<a href="https://console.groq.com" target="_blank">Groq Console</a> (超快速度，免费额度)';
            apiKeyInput.placeholder = '输入 Groq API 密钥';
        } else {
            helpText.innerHTML = '💡 获取密钥：<a href="https://platform.openai.com/api-keys" target="_blank">OpenAI Platform</a> ($5信用额度)';
            apiKeyInput.placeholder = '输入 OpenAI API 密钥 (sk-...)';
        }
    });

    // Enter key support
    document.getElementById('apiKey').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            roastDocument();
        }
    });
});
