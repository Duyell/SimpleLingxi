// ========== 配置信息 ==========
const API_CONFIG = {
    url: 'http://localhost:3000/api/aliyun/chat/completions',
    model: 'qwen3.5-plus',
};

// ========== 全局变量 ==========
let selectedImage = null; // 存储选择的图片
let isPreviewShow = false; // 是否显示预览
let currentMessages = []; // 存储当前对话历史
let isGenerating = false; // 是否正在生成回复
let abortController = null; // 用于中断请求
let currentAiMessageElement = null; // 当前正在流式输出的AI消息元素
let currentContentDiv = null; // 当前AI消息的内容容器
let fullResponse = ''; // 完整的AI回复内容
function initTheme() {
    const currentTheme = localStorage.getItem('pageTheme') || 'dark';
    const body = document.body;
    const sunIconBtn = document.querySelector('.sun-icon');
    
    // 设置背景色
    if (currentTheme === 'light') {
        body.style.backgroundColor = '#faf7f2';
        adjustLightThemeStyles(true);
        // 切换图标（太阳→月亮）
        if (sunIconBtn) {
            sunIconBtn.classList.remove('fa-sun');
            sunIconBtn.classList.add('fa-moon');
        }
    } else {
        body.style.backgroundColor = '#0f172a';
        adjustLightThemeStyles(false);
        if (sunIconBtn) {
            sunIconBtn.classList.remove('fa-moon');
            sunIconBtn.classList.add('fa-sun');
        }
    }
}

function bindThemeToggle() {
    const sunIconBtn = document.querySelector('.sun-icon');
    if (!sunIconBtn) return; 

    sunIconBtn.addEventListener('click', function() {
        const currentTheme = localStorage.getItem('pageTheme') || 'dark';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        // 存储新主题到本地（刷新不丢失）
        localStorage.setItem('pageTheme', newTheme);
        
        // 切换样式和背景
        if (newTheme === 'light') {
            document.body.style.backgroundColor = '#faf7f2';
            adjustLightThemeStyles(true);
            this.classList.remove('fa-sun');
            this.classList.add('fa-moon');
        } else {
            document.body.style.backgroundColor = '#0f172a';
            adjustLightThemeStyles(false);
            this.classList.remove('fa-moon');
            this.classList.add('fa-sun');
        }
    });
}


function adjustLightThemeStyles(isLight) {
    // 只切换body类
    if (isLight) {
        document.body.classList.remove('theme-dark');
        document.body.classList.add('theme-light');
    } else {
        document.body.classList.remove('theme-light');
        document.body.classList.add('theme-dark');
    }
}

// 输入框自动扩展高度
function autoResizeTextarea() {
    const textarea = document.querySelector('.user-input');
    if (!textarea) return;
    
    const initialHeight = 40;
    const maxHeight = 80;

    function adjustHeight() {
        
        if (textarea.value.trim() === '') {
            textarea.style.height = initialHeight + 'px';
            
        }else{
            const contentHeight = this.scrollHeight;
            const targerHeight = Math.min(Math.max(contentHeight,initialHeight), maxHeight);
            this.style.height = targerHeight + 'px';
        }
        checkSendIconStatus(); // 每次时检查发送按钮状态
    }

    textarea.addEventListener('input', adjustHeight);
    // 补充快捷键/删除场景（如 ctrl+a 删除、backspace/delete 连续删除）
    textarea.addEventListener('keyup', adjustHeight);
    // 粘贴事件（覆盖手动粘贴/快捷键粘贴）
    textarea.addEventListener('paste', adjustHeight);
    // 剪切事件（ctrl+x 剪切内容）
    textarea.addEventListener('cut', adjustHeight);
    // 撤销/重做
    textarea.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'y')) {
            // 延迟执行：等待撤销/重做完成后再计算高度
            setTimeout(() => adjustHeight.call(textarea), 0);
        }
    });
    // 拖拽文本进入输入框（拖拽粘贴场景）
    textarea.addEventListener('drop', adjustHeight);
    // 失去焦点时兜底（防止极端场景高度异常）
    textarea.addEventListener('blur', adjustHeight);

    // 初始化高度
    adjustHeight.call(textarea);
}

// ========== 图片选择与预览逻辑 ==========
function bindImageUpload() {
    const uploadIcon = document.querySelector('.upload-icon');
    const fileUpload = document.getElementById('file-upload');
    const previewContainer = document.querySelector('.preview-container');
    const previewImg = document.querySelector('.preview-img');
    const previewClose = document.querySelector('.preview-close');
    const sendIcon = document.querySelector('.send-icon');

    if (!uploadIcon || !fileUpload || !previewContainer) return;

    // 1. 点击链接图标触发图片选择
    uploadIcon.addEventListener('click', () => {
        fileUpload.click();
    });

    // 2. 选择图片后处理预览
    fileUpload.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        // 仅处理图片文件
        if (!file.type.startsWith('image/')) {
            alert('仅支持选择图片文件！');
            fileUpload.value = '';
            return;
        }

        // 存储选中的图片
        selectedImage = file;
        // 创建预览URL
        const previewUrl = URL.createObjectURL(file);
        previewImg.src = previewUrl;
        
        // 显示预览容器，隐藏链接图标
        previewContainer.style.display = 'flex';
        uploadIcon.style.display = 'none';
        isPreviewShow = true;

        // 更新发送按钮状态
        checkSendIconStatus();
    });

    // 3. 关闭预览图（移除图片）
    previewClose.addEventListener('click', () => {
        // 释放预览URL，避免内存泄漏
        URL.revokeObjectURL(previewImg.src);
        previewImg.src = '';
        // 隐藏预览容器，显示链接图标
        previewContainer.style.display = 'none';
        uploadIcon.style.display = 'flex';
        isPreviewShow = false;
        // 清空选中的图片
        selectedImage = null;
        // 重置文件选择框（避免重复选同一张图不触发change）
        fileUpload.value = '';
        // 更新发送按钮状态
        checkSendIconStatus();
    });
}

// ========== 发送按钮状态控制 ==========
function checkSendIconStatus() {
    const userInput = document.querySelector('.user-input');
    const sendIcon = document.querySelector('.send-icon');
    const uploadIcon = document.querySelector('.upload-icon');
    if (!userInput || !sendIcon || !uploadIcon) return;

    // 有文字 或 有选中的图片 → 显示发送按钮
    const hasContent = userInput.value.trim() !== '' || isPreviewShow;
    if (hasContent) {
        sendIcon.style.display = 'flex';
        // 链接图标左移（给发送按钮腾位置）
        uploadIcon.classList.add('shift-left');
        sendIcon.classList.remove('disabled');
        sendIcon.classList.add('enabled');

    } else {
        sendIcon.style.display = 'none';
        // 链接图标恢复原位置
        uploadIcon.classList.remove('shift-left');
        sendIcon.classList.remove('enabled');
        sendIcon.classList.add('disabled');
    }
    
}

// ========== 发送逻辑（点击+回车） ==========
function bindSendAction() {
    const sendIcon = document.querySelector('.send-icon');
    const userInput = document.querySelector('.user-input');
    const previewContainer = document.querySelector('.preview-container');
    const uploadIcon = document.querySelector('.upload-icon');
    const fileUpload = document.getElementById('file-upload');

    if (!sendIcon || !userInput || !previewContainer || !uploadIcon || !fileUpload) return;

    // 1. 点击发送按钮发送
    sendIcon.addEventListener('click', sendContent);

    // 2. 回车发送（Shift+Enter换行，普通Enter发送）
    userInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendContent();
        } else if (e.key === 'Enter' && e.shiftKey) {
            // Shift+Enter 保留换行
            setTimeout(() => {
                if (typeof adjustHeight === 'function') {
                    adjustHeight.call(userInput);
                }
            }, 0);
            return;
        }
    });

    // ========== 核心发送函数 ==========
    async function sendContent() {
        const textContent = userInput.value.trim();
        
        // 无文字且无图片时不发送
        if (textContent === '' && !selectedImage) return;
        
        // 如果正在生成中，不允许新的发送
        if (isGenerating) {
            alert('请等待当前回复完成或停止生成');
            return;
        }
        
        // 隐藏首页，显示对话区域
        const homeSection = document.querySelector('.home-section');
        const chatContainer = document.querySelector('.chat-container');
        
        if (homeSection && homeSection.style.display !== 'none') {
            homeSection.style.display = 'none';
            if (chatContainer) chatContainer.style.display = 'flex';
        }
        
        // 添加用户消息到界面
        addUserMessage(textContent, selectedImage);
        
        
        const userMessage = {
            role: 'user',
            content: [
                { type: "text", text: textContent } // 文字部分保留
            ]
        };

        // 如果有选中的图片，转Base64并加入消息
        if (selectedImage) {
            // 图片转Base64（先定义工具函数，下面会加）
            const base64 = await fileToBase64(selectedImage);
            userMessage.content.push({
                type: "image_url",
                image_url: { url: base64 }
            });
        }
        currentMessages.push(userMessage);
        
        // 清空输入框
        userInput.value = '';
        userInput.style.height = '40px';
        
        // 清空图片预览
        if (selectedImage) {
            URL.revokeObjectURL(document.querySelector('.preview-img')?.src || '');
            previewContainer.style.display = 'none';
            uploadIcon.style.display = 'flex';
            
            isPreviewShow = false;
            selectedImage = null;
            fileUpload.value = '';
        }
        
        // 更新发送按钮状态
        checkSendIconStatus();
        
        // 调用AI接口
        await callAIStream();
    }
}

// 图片转Base64
function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
    });
}
// ========== 删除按钮逻辑 ==========
function bindClearAction() {
    const clearIcon = document.querySelector('.clear-icon');
    const userInput = document.querySelector('.user-input');
    const previewContainer = document.querySelector('.preview-container');
    const uploadIcon = document.querySelector('.upload-icon');
    const fileUpload = document.getElementById('file-upload');
    const previewImg = document.querySelector('.preview-img');

    // 元素不存在则不执行
    if (!clearIcon || !userInput || !previewContainer || !uploadIcon || !fileUpload || !previewImg) return;

    // 绑定点击事件
    clearIcon.addEventListener('click', function() {
        // 1. 清空输入框文字内容
        userInput.value = '';
        // 2. 重置输入框高度为初始值
        userInput.style.height = '40px';
        // 3. 清空图片预览（如有）
        if (selectedImage) {
            // 释放图片预览URL，避免内存泄漏
            URL.revokeObjectURL(previewImg.src);
            previewImg.src = '';
        }
        // 4. 隐藏图片预览容器，显示上传图标
        previewContainer.style.display = 'none';
        uploadIcon.style.display = 'flex';
        // 5. 重置图片相关全局变量
        selectedImage = null;
        isPreviewShow = false;
        // 6. 重置文件上传输入框（避免重复选同一张图不触发change事件）
        fileUpload.value = '';
        
        // 7. 更新发送按钮状态（清空后隐藏）
        checkSendIconStatus();
    });
}

document.addEventListener('DOMContentLoaded', function() {
    initTheme();    // 初始化主题
    bindThemeToggle(); // 绑定点击事件
    autoResizeTextarea(); // 初始化自动扩展高度
    bindImageUpload(); // 绑定图片上传与预览逻辑
    bindSendAction(); // 绑定发送逻辑
    bindClearAction(); // 绑定删除按钮逻辑

    bindCardClick(); // 绑定卡片点击事件
    bindStopAction(); // 绑定停止生成按钮
    bindClearChatAction(); // 绑定清除对话按钮
    const userInput = document.querySelector('.user-input');
    if (userInput) {
        userInput.addEventListener('input', checkSendIconStatus); // 输入时检查发送按钮状态
    }

        
    configureMarked(); // 配置marked解析器
});


// ========== 配置Marked解析器 ==========
function configureMarked() {
    marked.setOptions({
        breaks: true, // 支持GitHub风格的换行
        gfm: true,    // 支持GitHub风格的Markdown
        headerIds: false,
        mangle: false,
        highlight: function(code, lang) {
            if (lang && hljs.getLanguage(lang)) {
                try {
                    return hljs.highlight(code, { language: lang }).value;
                } catch (err) {
                    console.error(err);
                }
            }
            return code; // 如果语言不支持，返回原始代码
        }
    });
}


// ========== 卡片点击事件 ==========
function bindCardClick() {
    const cards = document.querySelectorAll('.card');
    cards.forEach(card => {
        card.addEventListener('click', function() {
            const prompt = this.dataset.prompt;
            if (prompt) {
                const userInput = document.querySelector('.user-input');
                userInput.value = prompt;
                checkSendIconStatus();
                
                
                const sendIcon = document.querySelector('.send-icon');
                if (sendIcon) {
                    sendIcon.click(); // 模拟点击发送按钮
                }
            }
        });
    });
}

// ========== 停止生成按钮 ==========
function bindStopAction() {
    const stopBtn = document.querySelector('.stop-btn');
    stopBtn.addEventListener('click', function() {
        if (abortController) {
            abortController.abort(); // 中断请求
            isGenerating = false;
            this.style.display = 'none';
            
            // 显示清除对话按钮
            document.querySelector('.clear-chat-btn').style.display = 'flex';
            
            // 添加一条提示消息
            if (currentAiMessageElement) {
                const contentDiv = currentAiMessageElement.querySelector('.message-content');
                if (contentDiv) {
                    contentDiv.innerHTML += '<p><em style="color: #999;">（生成已中断）</em></p>';
                }
            }
            
            currentAiMessageElement = null;
            currentContentDiv = null;
        }
    });
}

// ========== 清除对话按钮 ==========
function bindClearChatAction() {
    const clearChatBtn = document.querySelector('.clear-chat-btn');
    clearChatBtn.addEventListener('click', function() {
        // 清空对话历史
        currentMessages = [];
        fullResponse = '';
        
        // 隐藏对话区域，显示首页
        document.querySelector('.chat-container').style.display = 'none';
        document.querySelector('.home-section').style.display = 'block';
        
        // 隐藏清除按钮
        this.style.display = 'none';
        
        // 清空消息区域
        document.querySelector('.chat-messages').innerHTML = '';
        
        // 重置输入框状态
        const userInput = document.querySelector('.user-input');
        userInput.value = '';
        userInput.style.height = '40px';
        checkSendIconStatus();
    });
}

// ========== 添加用户消息 ==========
function addUserMessage(text, image = null) {
    const chatMessages = document.querySelector('.chat-messages');
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message user-message';
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = '<i class="fa-solid fa-user"></i>';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';
    
    let contentHTML = '';
    if (text) {
        contentHTML += `<p>${escapeHtml(text)}</p>`;
    }
    if (image) {
        contentHTML += `<img src="${URL.createObjectURL(image)}" style="max-width: 200px; border-radius: 8px; margin-top: 8px;">`;
    }
    
    contentDiv.innerHTML = contentHTML;
    
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(contentDiv);
    
    chatMessages.appendChild(messageDiv);
    scrollToBottom();
}

// ========== 添加AI消息占位 ==========
function addAIMessagePlaceholder() {
    const chatMessages = document.querySelector('.chat-messages');
    
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message ai-message';
    messageDiv.id = 'ai-message-' + Date.now();
    
    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.innerHTML = '<i class="fa-solid fa-robot"></i>';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content markdown-body';
    
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(contentDiv);
    chatMessages.appendChild(messageDiv);
    
    scrollToBottom();
    
    return {
        container: messageDiv,
        contentDiv: contentDiv
    };
}

// ========== 流式调用AI接口 ==========
async function callAIStream() {
    const stopBtn = document.querySelector('.stop-btn');
    const clearChatBtn = document.querySelector('.clear-chat-btn');
    
    stopBtn.style.display = 'flex';
    clearChatBtn.style.display = 'none';
    
    // 创建新的AI消息占位
    const messageElements = addAIMessagePlaceholder();
    currentAiMessageElement = messageElements.container;
    currentContentDiv = messageElements.contentDiv;
    
    // 设置中止控制器
    abortController = new AbortController();
    isGenerating = true;
    fullResponse = '';
    
    try {
        // 构建请求消息
        const messages = [
            { role: 'system', content: '你是一个有帮助的AI助手，请用Markdown格式回复，让回复更加美观易读。' },
            ...currentMessages
        ];
        
        // 调用API
        const response = await fetch('http://localhost:3000/api/aliyun', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // 'Authorization': `Bearer ${API_CONFIG.apiKey}`
            },
            body: JSON.stringify({
                model: API_CONFIG.model,
                messages: messages,
                stream: true, // 启用流式输出
                temperature: 0.7,
                max_tokens: 2000
            }),
            signal: abortController.signal
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`API错误: ${errorData.error?.message || response.statusText}`);
        }
        
        // 获取响应的可读流
        const reader = response.body.getReader();
        const decoder = new TextDecoder('utf-8');
        
        let buffer = ''; // 用于存储不完整的JSON数据
        
        while (true) {
            const { done, value } = await reader.read();
            
            if (done) {
                break;
            }
            
            // 解码二进制数据
            const chunk = decoder.decode(value, { stream: true });
            buffer += chunk;
            
            // 解析SSE格式的数据（data: {...}\n\n）
            const lines = buffer.split('\n');
            buffer = lines.pop() || ''; // 保留最后可能不完整的行
            
            for (const line of lines) {
                const trimmedLine = line.trim();
                if (trimmedLine.startsWith('data: ')) {
                    const data = trimmedLine.substring(6); // 去掉 'data: '
                    
                    if (data === '[DONE]') {
                        continue;
                    }
                    
                    try {
                        const parsed = JSON.parse(data);
                        const content = parsed.choices[0]?.delta?.content || '';
                        
                        if (content) {
                            fullResponse += content;
                            // 实时更新UI，使用Markdown渲染
                            updateAIResponse(currentContentDiv, fullResponse);
                        }
                    } catch (e) {
                        console.warn('JSON解析错误:', e, '原始数据:', data);
                    }
                }
            }
        }
        
        // 将完整的AI回复添加到历史记录
        const aiMessage = {
            role: 'assistant',
            content: fullResponse
        };
        currentMessages.push(aiMessage);
        
    } catch (error) {
        if (error.name === 'AbortError') {
            console.log('生成被中断');
            // 如果被中断，也把已生成的部分加入历史
            if (fullResponse) {
                currentMessages.push({
                    role: 'assistant',
                    content: fullResponse
                });
            }
        } else {
            console.error('API调用失败:', error);
            currentContentDiv.innerHTML = `<p style="color: #ff6b6b;">抱歉，发生错误：${error.message}</p>`;
        }
    } finally {
        // 生成完成或被中断
        isGenerating = false;
        stopBtn.style.display = 'none';
        clearChatBtn.style.display = 'flex';
        
        // 触发代码高亮
        document.querySelectorAll('pre code').forEach((block) => {
           if (block && block.parentElement) {
                hljs.highlightElement(block);
                addCopyButton(block.parentElement);
            }
        });
        
        currentAiMessageElement = null;
        currentContentDiv = null;
        abortController = null;
    }
}

// ========== 更新AI回复内容 ==========
function updateAIResponse(contentDiv, text) {
    try {
        // 使用marked解析Markdown
        const htmlContent = marked.parse(text);
        contentDiv.innerHTML = htmlContent;
        scrollToBottom();
    } catch (e) {
        console.error('Markdown解析错误:', e);
        // 如果Markdown解析失败，直接显示纯文本
        contentDiv.innerHTML = `<p>${escapeHtml(text)}</p>`;
    }
}

// ========== 为代码块添加复制按钮 ==========
function addCopyButton(codeBlock) {
    if (codeBlock.querySelector('.code-header')) return;
    
    const header = document.createElement('div');
    header.className = 'code-header';
    
    const copyBtn = document.createElement('button');
    copyBtn.className = 'copy-code-btn';
    copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> 复制';
    
    copyBtn.addEventListener('click', async () => {
        const code = codeBlock.querySelector('code').innerText;
        try {
            await navigator.clipboard.writeText(code);
            copyBtn.innerHTML = '<i class="fa-regular fa-check"></i> 已复制';
            copyBtn.classList.add('copied');
            
            setTimeout(() => {
                copyBtn.innerHTML = '<i class="fa-regular fa-copy"></i> 复制';
                copyBtn.classList.remove('copied');
            }, 2000);
        } catch (err) {
            console.error('复制失败:', err);
            alert('复制失败，请手动复制');
        }
    });
    
    header.appendChild(copyBtn);
    codeBlock.style.position = 'relative';
    codeBlock.appendChild(header);
}

// ========== 清空图片预览 ==========
function clearImagePreview() {
    const previewContainer = document.querySelector('.preview-container');
    const uploadIcon = document.querySelector('.upload-icon');
    const previewImg = document.querySelector('.preview-img');
    const fileUpload = document.getElementById('file-upload');
    
    if (selectedImage) {
        URL.revokeObjectURL(previewImg.src);
    }
    
    previewContainer.style.display = 'none';
    uploadIcon.style.display = 'flex';
    previewImg.src = '';
    selectedImage = null;
    isPreviewShow = false;
    fileUpload.value = '';
}

// ========== 滚动到底部 ==========
function scrollToBottom() {
    const chatMessages = document.querySelector('.chat-messages');
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// ========== HTML转义函数 ==========
function escapeHtml(unsafe) {
    if (!unsafe) return '';
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}