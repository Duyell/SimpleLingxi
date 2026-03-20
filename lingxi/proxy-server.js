require('dotenv').config();


const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const cors = require('cors');

const app = express();
const port = 3000;

// 增加请求体大小限制
app.use(express.json({ limit: '10mb' }));
app.use(express.text({ limit: '10mb' }));

// 允许所有跨域请求
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// 中间件：记录所有请求
app.use((req, res, next) => {
    console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url}`);
    next();
});

// 健康检查接口
app.get('/health', (req, res) => {
    res.json({ 
        status: 'running', 
        time: new Date().toLocaleString(),
        message: '代理服务器正常运行中'
    });
});

// 根路径提示
app.get('/', (req, res) => {
    res.json({
        message: '阿里云百炼代理服务器',
        endpoints: {
            health: '/health',
            proxy: '/api/aliyun'
        }
    });
});


// 直接处理请求（使用流式转发）
app.post('/api/aliyun', async (req, res) => {
    try {
        console.log('收到请求体:', JSON.stringify(req.body).substring(0, 200) + '...');
        
        // 设置 SSE 响应头
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        
        const response = await fetch('https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${process.env.DASHSCOPE_API_KEY}`,
                'Accept': 'text/event-stream'
            },
            body: JSON.stringify(req.body)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('阿里云返回错误:', response.status, errorText);
            return res.status(response.status).json({ error: errorText });
        }

        // 直接从流中读取并实时写入
        const reader = response.body.getReader();
        const decoder = new TextDecoder();

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            
            const chunk = decoder.decode(value);
            res.write(chunk);
        }
        
        res.end();
        
    } catch (error) {
        console.error('代理处理错误:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// 全局未捕获异常处理
process.on('uncaughtException', (err) => {
    console.log('⚠️ 捕获到未处理异常，但程序继续运行:', err.message);
});

process.on('unhandledRejection', (err) => {
    console.log('⚠️ 捕获到未处理的Promise拒绝，但程序继续运行:', err.message);
});

// 启动服务器
const server = app.listen(port, () => {
    console.log('\n' + '='.repeat(50));
    console.log('✅ 代理服务器启动成功！');
    console.log('='.repeat(50));
    console.log(`📡 地址: http://localhost:${port}`);
    console.log(`🔍 健康检查: http://localhost:${port}/health`);
    console.log(`🔄 代理接口: http://localhost:${port}/api/aliyun`);
    console.log('='.repeat(50));
    console.log('⏳ 正在等待请求... (按 Ctrl+C 停止)\n');
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`❌ 端口 ${port} 已被占用！`);
    } else {
        console.error('❌ 服务器启动错误:', err.message);
    }
});