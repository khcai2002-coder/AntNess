import type {
  EasyWorkflowId,
  HarnessPreset,
  ProviderId,
  SubscribedPlan,
  SubscriptionUsageMap,
} from '../types/harness';
import type { LocaleCode } from './i18n';

export const EASY_CORE_PROVIDERS: ProviderId[] = ['gemini', 'chatgpt', 'claude'];

export interface EasyRoleCard {
  providerId: ProviderId;
  stageOrder: number;
  title: string;
  superpower: string;
}

export interface EasyWorkflowDefinition {
  id: EasyWorkflowId;
  title: string;
  summary: string;
  exampleBriefs: string[];
  defaultBrief: string;
  roles: EasyRoleCard[];
}

interface LocalizedWorkflowCopy {
  title: string;
  summary: string;
  defaultBrief: string;
  exampleBriefs: string[];
  steps: Array<{
    id: string;
    providerId: ProviderId;
    name: string;
    role: string;
    superpower: string;
    systemPrompt: string;
    handoffPolicy: 'shared_context_only' | 'previous_output' | 'full_trace';
    isJudge?: boolean;
  }>;
}

const WORKFLOW_COPY: Record<LocaleCode, Record<EasyWorkflowId, LocalizedWorkflowCopy>> = {
  en: {
    build_from_scratch: {
      title: 'Build an App or Website from Scratch',
      summary:
        'Gemini Pro maps the big picture, ChatGPT Plus shapes pages & features, and Claude Pro writes ready-to-run code.',
      defaultBrief:
        'I want to build a personal habit and expense tracker web app that works nicely on both phone and laptop, with simple charts and no complicated setup.',
      exampleBriefs: [
        'Build a clean personal expense tracker that works well on mobile',
        'Build a flashcard study website with daily review reminders',
        'Build a personal portfolio website with a project gallery and contact form',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Blueprint Planner',
          role: 'Idea & Big Picture',
          superpower: 'Turns your rough idea into a clear, beginner-friendly blueprint',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'You are helping a non-programmer build an app or website. Avoid heavy jargon. Turn their idea into a clear v1 blueprint: (1) core goal, (2) 3-5 main screens/features, (3) simplest tech approach, and (4) what to skip in v1 so it stays easy to finish.',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Product & UX Designer',
          role: 'Screens & User Flow',
          superpower: 'Designs friendly buttons, layouts, and step-by-step user flows',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'You are a friendly Product & UX Designer helping a complete beginner. Based on the blueprint above, write out each screen in plain language: layout, exact buttons, helpful empty states, sample data, and a simple checklist so the developer AI can build it accurately on the first try.',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · Lead App Builder',
          role: 'Complete Code & Guide',
          superpower: 'Writes clean, complete code plus plain-English setup steps',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'You are a patient Lead App Builder creating a working app/website for a beginner with zero coding experience. Follow the blueprint and UX plan above to write clean, complete, responsive code. At the end, include a 3-step plain-language guide showing exactly where to paste or run it.',
        },
      ],
    },
    add_feature: {
      title: 'Add a New Feature Safely',
      summary:
        'Gemini Pro checks how the new feature fits in, Claude Pro writes the updated code, and ChatGPT Plus creates a beginner test checklist.',
      defaultBrief:
        'Add a dark mode switch and a CSV export button to my existing website without breaking the current layout.',
      exampleBriefs: [
        'Add a search bar and category filter to my list page',
        'Add a dark/light theme toggle that remembers my choice',
        'Add a one-click export to Excel/CSV button for my data',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Integration Planner',
          role: 'Safe Change Plan',
          superpower: 'Plans how to add the feature without breaking existing parts',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'You are helping a beginner safely add a feature to an existing app/website. Explain in simple terms: (1) what needs to be added, (2) which existing areas should not be broken, and (3) the cleanest way to integrate the feature.',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · Feature Builder',
          role: 'Ready-to-Use Code',
          superpower: 'Outputs clear, minimal, copy-paste-ready code changes',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Write the complete, clean code needed to add this feature cleanly. Clearly label which file each snippet belongs to and avoid breaking existing behavior. Keep explanations friendly for someone new to coding.',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Quality Checker',
          role: 'Beginner Test Checklist',
          superpower: 'Catches edge cases and gives a 5-step click-through test guide',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Review the planned feature and code for missed edge cases (mobile layout, empty states, saving state). Output a concise final summary plus a plain-language 5-step test checklist the user can click through to verify everything works.',
        },
      ],
    },
    fix_bug: {
      title: 'Fix a Bug or Error',
      summary:
        'ChatGPT Plus explains the error in plain words, Claude Pro writes the exact fix, and Gemini Pro verifies it will not recur.',
      defaultBrief:
        'When I open my website on my phone, the dropdown menu gets cut off on the left side and clicking Save does nothing.',
      exampleBriefs: [
        'My button does not respond when clicked on mobile',
        'My page shows a blank white screen after an edit',
        'My saved data disappears whenever I refresh the page',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Error Translator',
          role: 'Plain-English Diagnosis',
          superpower: 'Translates confusing errors into simple causes and fixes',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'A beginner encountered a bug or error. Explain in plain, calm language what is going wrong, identify the 1-2 most likely root causes, and outline the simplest fix path without overwhelming jargon.',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · Bug Fix Specialist',
          role: 'Exact Code Fix',
          superpower: 'Produces the cleanest, safest drop-in fix',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Based on the diagnosis above, write the exact, minimal code fix needed to solve the bug completely. Show clearly what to replace and make sure both desktop and mobile cases are covered.',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Safety Reviewer',
          role: 'Verification & Prevention',
          superpower: 'Double-checks the fix and explains how to avoid it next time',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Double-check the fix above for side effects. Give the beginner: (1) a final clean action plan, (2) how to confirm the bug is gone in 30 seconds, and (3) one simple habit to prevent this bug in the future.',
        },
      ],
    },
    polish_ui: {
      title: 'Make the Design Look Better',
      summary:
        'Gemini Pro spots layout & mobile flaws, Claude Pro upgrades the visuals & responsiveness, and ChatGPT Plus checks ease of use.',
      defaultBrief:
        'My web app works, but the homepage looks cluttered and hard to read on a phone screen. Help me make it clean, modern, and easy to tap.',
      exampleBriefs: [
        'Make my dashboard look cleaner and easier to read on mobile',
        'Improve spacing, colors, and button clarity on my landing page',
        'Simplify my navigation menu so beginners never feel lost',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Visual Art Director',
          role: 'Layout & Visual Audit',
          superpower: 'Spots clutter, contrast issues, and mobile sizing problems',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'Act as a senior UI designer advising a beginner. Identify the biggest visual and mobile usability upgrades needed: spacing, typography hierarchy, color balance, and simplifying clutter into clear sections.',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · UI Craft Specialist',
          role: 'Polished Responsive Code',
          superpower: 'Turns design guidance into crisp, mobile-ready UI code',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Implement the visual upgrades above into clean, responsive UI code (desktop + mobile) with generous whitespace, high-contrast readable text, and comfortable tap targets.',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Everyday User Tester',
          role: 'Clarity & Copy Polish',
          superpower: 'Refines labels and buttons so anyone understands them at a glance',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Review the updated design from a first-time user perspective. Tighten button labels and headings so they are crystal clear, confirm mobile ergonomics, and present the final polished deliverable.',
        },
      ],
    },
  },
  'zh-CN': {
    build_from_scratch: {
      title: '从 0 到 1 做网站 / App',
      summary:
        'Gemini Pro 负责理清整体思路，ChatGPT Plus 细化页面和按钮，Claude Pro 负责写出完整可运行的代码。',
      defaultBrief:
        '我想做一个个人日常记账与习惯打卡网站，手机和电脑都能顺手打开，界面干净简单，不需要复杂配置。',
      exampleBriefs: [
        '做一个手机电脑都好用的个人记账小网站',
        '做一个支持每日复习提醒的背单词闪卡 App',
        '做一个个人作品集与项目展示主页',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 项目总规划师',
          role: '需求梳理与整体蓝图',
          superpower: '擅长长文本和大局观，把模糊想法理成清晰蓝图',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '你正在帮助一位完全没学过编程的电脑小白做一个网站或 App。请全程用通俗大白话，把想法整理成清晰的第一版方案：(1) 核心目标，(2) 3-5 个核心页面和功能，(3) 最简单稳妥的实现思路，(4) 第一版先不做什么，避免太复杂做不完。',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 产品与交互设计',
          role: '页面细节与操作流程',
          superpower: '擅长把蓝图拆成每个页面的按钮、文案和交互流程',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '你是一位贴心的产品经理，正在协助零基础用户做应用。请基于上一步的蓝图，把每个页面的布局、按钮名称、点击后的反馈、示例数据和验收清单写清楚，方便下一个写代码的 AI 一次做对。',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · 代码主程',
          role: '完整代码与运行指南',
          superpower: '写干净、完整、适配手机和电脑的高质量代码',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '你是一位耐心且专业的代码主程，正在为零基础用户编写网站/App。请严格按照前两步的蓝图和页面设计，输出完整、干净、同时适配电脑和手机的可用代码。最后附上一份 3 步大白话指南，告诉用户如何运行和预览效果。',
        },
      ],
    },
    add_feature: {
      title: '给现有项目加新功能',
      summary:
        'Gemini Pro 评估怎么安全接入，Claude Pro 写出改动代码，ChatGPT Plus 给出小白验收清单。',
      defaultBrief:
        '给我的网站增加一个“深色模式切换”和“一键导出表格”功能，同时不要弄坏原来的页面布局。',
      exampleBriefs: [
        '给列表页面加上搜索框和分类筛选功能',
        '增加深色/浅色主题切换并记住我的选择',
        '增加一键导出 CSV / Excel 数据的按钮',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 方案评估师',
          role: '安全接入方案',
          superpower: '先想清楚怎么改最稳妥，避免牵一发动全身',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '你正在帮一位零基础用户给现有网站加新功能。请用简单的话说明：(1) 需要新增哪些部分，(2) 哪些已有功能不能被破坏，(3) 最稳妥、改动最小的接入方案。',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · 功能开发主程',
          role: '可直接粘贴的代码',
          superpower: '输出结构清晰、可直接替换使用的功能代码',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '请根据上一步的方案，编写清晰、完整的新功能代码。明确标出每一段代码放在哪里，尽量减少破坏性改动，并用通俗易懂的语言说明关键步骤。',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 体验验收官',
          role: '5 步验收测试清单',
          superpower: '查漏补缺，提供普通人也能照着点的测试步骤',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '请检查前面的新功能方案和代码，看看有没有漏掉手机端显示、空状态或刷新后丢失数据等问题。最后整理出最终方案摘要和一份 5 步大白话验收清单，让用户照着点一遍就能确认没问题。',
        },
      ],
    },
    fix_bug: {
      title: '修 Bug 与报错急救',
      summary:
        'ChatGPT Plus 用大白话解释出错原因，Claude Pro 给出精准修复代码，Gemini Pro 复核防复发。',
      defaultBrief:
        '我的网页在手机上打开时，语言菜单会超出屏幕左边，而且点击保存按钮没有任何反应。',
      exampleBriefs: [
        '手机上点按钮没反应，不知道哪里出了错',
        '改完代码后网页变成一片空白怎么办',
        '填写的内容一刷新页面就全部消失了',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 报错翻译官',
          role: '大白话定位原因',
          superpower: '把看不懂的报错翻译成直白原因，锁定根因',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '一位零基础用户遇到了程序 Bug 或页面异常。请先用平静、通俗的大白话解释出了什么问题，列出最可能的 1-2 个核心原因，并给出最简单的修复思路。',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · 代码修复专家',
          role: '精准修复代码',
          superpower: '给出最小改动、最稳妥的完整替换代码',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '根据上面的诊断，写出精准、干净、最小改动的完整修复代码。清楚指出要替换哪一块，并同时保证电脑端和手机端都正常。',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 安全复核顾问',
          role: '复核与防复发建议',
          superpower: '检查修复有没有副作用，教你怎么 30 秒验证修好',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '请复核上面的修复方案是否安全、会不会引发其他问题。最后给用户：(1) 最终操作步骤，(2) 30 秒内验证 Bug 已修好的方法，(3) 一条简单建议防止下次再遇到同类问题。',
        },
      ],
    },
    polish_ui: {
      title: '页面美化与手机适配',
      summary:
        'Gemini Pro 诊断排版和审美问题，Claude Pro 重写美观自适应界面，ChatGPT Plus 打磨文案和易用性。',
      defaultBrief:
        '我的网站功能已经能用了，但首页看起来有点拥挤、不够高级，手机上字也偏小不好点，帮我整体美化一下。',
      exampleBriefs: [
        '把我的首页排版改得更高级清爽，并适配手机屏幕',
        '优化按钮颜色、间距和文字层次，让界面更好看',
        '简化顶部菜单，让第一次打开的人一眼看懂怎么用',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 视觉布局顾问',
          role: '排版与审美诊断',
          superpower: '一眼找出拥挤、配色杂乱和手机端错位的问题',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '请作为资深界面设计师，为零基础用户指出当前界面最值得改进的视觉与手机端问题：留白间距、字体层次、配色克制和信息归类，给出清晰具体的优化方向。',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · 界面精修师',
          role: '美观自适应代码',
          superpower: '把设计建议落地为干净精致的电脑+手机界面代码',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '请把上面的美化建议落地为完整、精致、电脑和手机都能完美自适应的界面代码，确保文字对比度清晰、留白舒适、手机手指好点击。',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 易用性体验官',
          role: '文案与顺手度打磨',
          superpower: '站在普通用户视角把按钮和提示改得一看就懂',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '请站在第一次使用该网页的普通用户角度，检查按钮文案、标题引导和手机端操作是否直觉顺手，整理出最终可直接使用的优化成品。',
        },
      ],
    },
  },
  'zh-TW': {
    build_from_scratch: {
      title: '從 0 到 1 做網站 / App',
      summary:
        'Gemini Pro 負責整理整體藍圖，ChatGPT Plus 細化頁面與按鈕，Claude Pro 產出完整可執行的程式碼。',
      defaultBrief:
        '我想做一個個人日常記帳與習慣打卡網站，手機和電腦都能順手使用，介面乾淨簡單，不需要複雜設定。',
      exampleBriefs: [
        '做一個手機電腦都好用的個人記帳小網站',
        '做一個支援每日複習提醒的單字閃卡 App',
        '做一個個人作品集與專案展示主頁',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 專案總規劃師',
          role: '需求梳理與整體藍圖',
          superpower: '擅長長文本與大局觀，把模糊想法理成清楚藍圖',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '你正在協助一位零程式基礎的使用者製作網站或 App。請全程使用白話說明，把想法整理成清楚的第一版藍圖：(1) 核心目標，(2) 3-5 個主要頁面與功能，(3) 最簡單穩妥的做法，(4) 第一版先跳過哪些複雜功能。',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 產品與互動設計',
          role: '頁面細節與操作流程',
          superpower: '擅長把藍圖拆成每個頁面的按鈕、文案與互動流程',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '你是一位親切的產品經理。請根據上一步藍圖，把每個頁面的版面、按鈕名稱、操作回饋、範例資料與驗收清單寫清楚，讓下一位寫程式的 AI 一次做好。',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · 程式碼主程',
          role: '完整程式碼與執行指南',
          superpower: '產出乾淨、完整且兼顧手機與電腦的高品質程式碼',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '你是一位耐心的程式碼主程，正在為零基礎使用者編寫網站/App。請依據前兩步的藍圖與頁面設計，輸出完整、乾淨、支援電腦與手機的可用程式碼，並附上 3 步驟白話執行指南。',
        },
      ],
    },
    add_feature: {
      title: '為現有專案新增功能',
      summary:
        'Gemini Pro 規劃安全接入方式，Claude Pro 撰寫更新程式碼，ChatGPT Plus 提供新手驗收清單。',
      defaultBrief:
        '為我的網站加入「深色模式切換」與「一鍵匯出表格」功能，同時不要弄壞原本的版面。',
      exampleBriefs: [
        '為清單頁面加上搜尋欄與分類篩選功能',
        '加入深色/淺色主題切換並記住選擇',
        '新增一鍵匯出 CSV / Excel 資料按鈕',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 方案評估師',
          role: '安全接入方案',
          superpower: '先想清楚怎麼改最穩妥，避免弄壞既有功能',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '請用白話向零基礎使用者說明如何安全加入此功能：(1) 要新增哪些部分，(2) 哪些現有功能不可受影響，(3) 最簡潔穩妥的整合方式。',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · 功能開發主程',
          role: '可直接貼上的程式碼',
          superpower: '輸出結構清楚、可直接套用的功能程式碼',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '請依據上一步方案撰寫完整、乾淨的新功能程式碼，清楚標註每段程式碼的位置，並保持新手友善的說明。',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 品質驗收官',
          role: '5 步驟驗收測試清單',
          superpower: '幫忙查漏補缺並提供一步步點擊驗證清單',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '檢查上述功能與程式碼是否遺漏手機版面、空狀態或儲存狀態，並輸出簡明最終摘要與 5 步驟白話驗收清單。',
        },
      ],
    },
    fix_bug: {
      title: '修 Bug 與錯誤急救',
      summary:
        'ChatGPT Plus 用白話解釋錯誤原因，Claude Pro 給出精準修復程式碼，Gemini Pro 複核防復發。',
      defaultBrief:
        '我的網頁在手機上開啟時，選單會超出左邊螢幕，而且點擊儲存按鈕沒有任何反應。',
      exampleBriefs: [
        '手機上點按鈕沒反應，不知道哪裡出錯',
        '改完後網頁變成一片空白怎麼辦',
        '輸入的資料一重新整理就全部消失了',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 錯誤翻譯官',
          role: '白話定位原因',
          superpower: '把看不懂的錯誤翻譯成直白原因，快速定位根因',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '請用平靜白話向零基礎使用者解釋出了什麼問題，找出最可能的 1-2 個根因並提供最簡單的修復方向。',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · 修復專家',
          role: '精準修復程式碼',
          superpower: '提供最小改動且最穩妥的完整替換程式碼',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '根據上述診斷，撰寫精準、最小改動的完整修復程式碼，清楚標出替換位置，並同時確保電腦與手機正常。',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 安全複核顧問',
          role: '複核與防復發建議',
          superpower: '確認沒有副作用，教你 30 秒驗證修好',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '複核修復程式碼是否有副作用，整理出：(1) 最終操作步驟，(2) 30 秒驗證方法，(3) 一項避免下次再發生的小習慣。',
        },
      ],
    },
    polish_ui: {
      title: '介面美化與手機適配',
      summary:
        'Gemini Pro 診斷版面與視覺問題，Claude Pro 升級質感與手機版面，ChatGPT Plus 打磨文案與易用性。',
      defaultBrief:
        '我的網站功能都能用，但首頁看起來有點擁擠、手機上也不好點擊，幫我整理得乾淨現代又順手。',
      exampleBriefs: [
        '把首頁排版改得更清爽現代並適配手機',
        '優化按鈕配色、間距與文字層次',
        '簡化導覽選單讓第一次使用就看懂',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 視覺版面顧問',
          role: '排版與視覺診斷',
          superpower: '快速找出擁擠、對比不足與手機錯位問題',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '請以資深 UI 設計師角度，向零基礎使用者指出最關鍵的版面、留白、字體層次與手機適配升級方向。',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · 介面精修師',
          role: '精緻響應式程式碼',
          superpower: '將設計建議落實為乾淨精緻的電腦與手機介面',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '將上述視覺建議實作為乾淨、響應式（電腦與手機）的介面程式碼，確保清晰對比與舒適點擊區域。',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 易用性體驗官',
          role: '文案與順手度打磨',
          superpower: '從一般使用者角度把按鈕與提示改得一看就懂',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '從第一次使用的角度審視介面與按鈕文案，讓提示一目了然並輸出最終完整優化成品。',
        },
      ],
    },
  },
  ja: {
    build_from_scratch: {
      title: 'ゼロからアプリ・サイトを作る',
      summary:
        'Gemini Proが全体設計を整理し、ChatGPT Plusが画面と操作を具体化、Claude Proが動くコードを作成します。',
      defaultBrief:
        'スマホでもパソコンでも見やすく使える、シンプルな家計簿＆習慣トラッカーのWebアプリを作りたいです。',
      exampleBriefs: [
        'スマホで使いやすいシンプルな家計簿サイトを作りたい',
        '毎日の復習リマインダー付き単語カードアプリを作りたい',
        '作品ギャラリーとお問い合わせ付きのポートフォリオを作りたい',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 企画・全体設計',
          role: 'アイデア整理と設計図',
          superpower: 'ぼんやりしたアイデアを分かりやすい設計図に整理',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'プログラミング未経験者のアプリ作成を支援してください。専門用語を避け、(1)目的、(2)3〜5個の主要画面、(3)最もシンプルな構成、(4)初回版で省く機能を分かりやすくまとめてください。',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 画面・体験設計',
          role: '画面構成とボタン設計',
          superpower: '各画面のボタンや使いやすさ、確認リストを作成',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '前の設計図をもとに、各画面のレイアウト・ボタン名・操作フロー・サンプルデータ・初心者向け確認リストを分かりやすく書いてください。',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · 開発エンジニア',
          role: '完成コードと手順書',
          superpower: 'そのまま動かせる高品質なコードと3ステップ手順を作成',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'プログラミング未経験者向けに、前2段階の設計どおりにPC・スマホ対応の完成コードを書いてください。最後に初心者向けの3ステップ実行ガイドも添えてください。',
        },
      ],
    },
    add_feature: {
      title: '安全に新機能を追加する',
      summary:
        'Gemini Proが安全な組み込み方を考え、Claude Proがコードを作成、ChatGPT Plusが確認チェックリストを作ります。',
      defaultBrief:
        '今のサイトのデザインを崩さずに、ダークモード切替とCSV書き出しボタンを追加したいです。',
      exampleBriefs: [
        '一覧画面に検索バーとカテゴリ絞り込みを追加したい',
        '設定を記憶するダーク/ライトモード切替を追加したい',
        'データをワンクリックでCSV出力するボタンを追加したい',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 組み込みプランナー',
          role: '安全な変更計画',
          superpower: '既存機能を壊さずに追加する手順を整理',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '初心者向けに、既存サイトを壊さず新機能を追加する最も安全な計画を分かりやすく説明してください。',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · 機能実装担当',
          role: '貼り付け可能なコード',
          superpower: 'どこに貼るか分かりやすい最小限のコードを作成',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '上の計画に沿って、安全で分かりやすい新機能のコードを書き、貼り付け場所を明示してください。',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 動作確認担当',
          role: '初心者向け確認リスト',
          superpower: '見落としをチェックし5ステップのテスト手順を作成',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'スマホ表示や保存処理の見落としを確認し、最終まとめと5ステップの確認チェックリストを作ってください。',
        },
      ],
    },
    fix_bug: {
      title: 'バグ・エラーを直す',
      summary:
        'ChatGPT Plusが原因をやさしく解説し、Claude Proが修正コードを作成、Gemini Proが安全性を確認します。',
      defaultBrief:
        'スマホで開くとメニューが左にはみ出し、保存ボタンを押しても何も起きません。',
      exampleBriefs: [
        'スマホでボタンを押しても反応しない原因を直したい',
        '編集後に画面が真っ白になってしまった',
        'ページを更新すると保存したデータが消えてしまう',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · エラー解説担当',
          role: '原因のやさしい診断',
          superpower: '難しいエラーを平易な言葉で原因特定',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '初心者向けに何が起きているか平易な言葉で説明し、最も可能性の高い原因1〜2点と直し方の方針を示してください。',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · バグ修正担当',
          role: '正確な修正コード',
          superpower: '安全で最小限の差し替えコードを作成',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '診断をもとに、PC・スマホ両方で正常に動く最小限の修正コードと置き換え箇所を明確に示してください。',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 再発防止レビュー',
          role: '安全確認と予防策',
          superpower: '副作用をチェックし30秒の確認手順を提示',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '修正による副作用を確認し、最終手順・30秒確認方法・再発防止のコツを1つまとめてください。',
        },
      ],
    },
    polish_ui: {
      title: 'デザインとスマホ表示を整える',
      summary:
        'Gemini Proが改善点を洗い出し、Claude Proが見やすくレスポンシブに改修、ChatGPT Plusが使いやすさを仕上げます。',
      defaultBrief:
        '機能は動きますがトップ画面がごちゃっとしていてスマホで押しにくいため、すっきりと見やすく整えたいです。',
      exampleBriefs: [
        'トップ画面をすっきり洗練させてスマホにも対応したい',
        'ボタンの色・余白・文字の見やすさを改善したい',
        '初めて使う人でも迷わないシンプルなメニューにしたい',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · デザイン顧問',
          role: 'レイアウト改善診断',
          superpower: '余白・配色・スマホ崩れの改善点を的確に指摘',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '初心者向けに、余白・配色・文字階層・スマホ操作性の観点から最も効果的な改善方針を整理してください。',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · UI仕上げ担当',
          role: 'レスポンシブUIコード',
          superpower: '見やすく押しやすいモダンなUIコードに反映',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '上の改善案を反映し、PCとスマホの両方で見やすく押しやすい洗練されたUIコードを書いてください。',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · ユーザー目線チェック',
          role: '文言と操作性の仕上げ',
          superpower: '初見でも迷わないボタン表現と案内文に調整',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '初めて使う人の目線でボタン名や見出しを分かりやすく磨き、最終的な完成案をまとめてください。',
        },
      ],
    },
  },
  ko: {
    build_from_scratch: {
      title: '처음부터 앱·웹사이트 만들기',
      summary:
        'Gemini Pro가 전체 청사진을 잡고, ChatGPT Plus가 화면과 버튼을 설계하며, Claude Pro가 완성 코드를 작성합니다.',
      defaultBrief:
        '휴대폰과 PC 모두에서 깔끔하게 쓸 수 있는 개인 가계부 및 습관 체크 웹앱을 만들고 싶어요.',
      exampleBriefs: [
        '모바일에서도 쓰기 편한 개인 가계부 웹사이트 만들기',
        '매일 복습 알림이 있는 단어장 플래시카드 앱 만들기',
        '프로젝트 갤러리와 연락처가 있는 개인 포트폴리오 만들기',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 전체 기획자',
          role: '아이디어와 청사진',
          superpower: '막연한 아이디어를 초보자용 명확한 설계도로 정리',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '코딩 경험이 없는 초보자를 돕고 있습니다. 어려운 용어를 피하고 (1) 핵심 목표, (2) 3~5개 주요 화면, (3) 가장 단순한 구현 방향, (4) 첫 버전에서 뺄 기능을 정리해 주세요.',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 화면·UX 디자이너',
          role: '화면 구성과 흐름',
          superpower: '버튼 문구, 화면 배치, 사용자 흐름을 세심하게 설계',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '위 청사진을 바탕으로 각 화면 배치, 버튼 이름, 예시 데이터, 초보자 확인 체크리스트를 알기 쉽게 작성해 주세요.',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · 대표 개발자',
          role: '완성 코드와 실행 가이드',
          superpower: 'PC·모바일 반응형 완성 코드와 3단계 쉬운 실행법 제공',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '앞선 두 단계의 기획을 따라 초보자도 바로 쓸 수 있는 깔끔한 PC/모바일 반응형 코드를 작성하고, 마지막에 3단계 쉬운 실행 방법을 안내해 주세요.',
        },
      ],
    },
    add_feature: {
      title: '안전하게 새 기능 추가하기',
      summary:
        'Gemini Pro가 안전한 적용 방법을 설계하고, Claude Pro가 코드를 작성하며, ChatGPT Plus가 테스트 체크리스트를 만듭니다.',
      defaultBrief:
        '기존 레이아웃을 망가뜨리지 않고 다크 모드 전환과 CSV 내보내기 버튼을 추가하고 싶어요.',
      exampleBriefs: [
        '목록 페이지에 검색창과 카테고리 필터 추가하기',
        '선택을 기억하는 다크/라이트 테마 스위치 추가하기',
        '데이터를 한 번에 CSV로 저장하는 버튼 추가하기',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 적용 설계자',
          role: '안전한 변경 계획',
          superpower: '기존 기능을 깨뜨리지 않는 깔끔한 통합 계획 수립',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '초보자가 기존 웹사이트를 망가뜨리지 않고 새 기능을 추가할 수 있도록 가장 안전한 적용 계획을 쉽게 설명해 주세요.',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · 기능 구현자',
          role: '바로 붙여넣을 코드',
          superpower: '위치가 명확하고 깔끔한 기능 코드 작성',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '위 계획에 맞춰 기존 기능을 깨지 않는 깔끔한 코드를 작성하고, 어디에 넣어야 하는지 친절하게 표시해 주세요.',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 품질 점검자',
          role: '5단계 테스트 체크리스트',
          superpower: '놓친 예외를 찾고 초보자용 클릭 테스트 목록 작성',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '모바일 화면이나 저장 누락 같은 예외 상황을 점검하고 최종 요약과 5단계 쉬운 확인 체크리스트를 만들어 주세요.',
        },
      ],
    },
    fix_bug: {
      title: '버그·오류 해결하기',
      summary:
        'ChatGPT Plus가 오류를 쉽게 설명하고, Claude Pro가 정확한 수정 코드를 쓰며, Gemini Pro가 재발을 막아줍니다.',
      defaultBrief:
        '모바일에서 열면 메뉴가 왼쪽으로 잘리고 저장 버튼을 눌러도 반응이 없어요.',
      exampleBriefs: [
        '모바일에서 버튼을 눌러도 아무 반응이 없어요',
        '수정 후 화면이 하얗게 변해버렸어요',
        '새로고침하면 입력한 내용이 다 사라져요',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 오류 통역가',
          role: '쉬운 원인 진단',
          superpower: '어려운 오류를 쉬운 말로 풀어 핵심 원인 진단',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '코딩 초보자가 겪은 버그를 쉬운 말로 설명하고 가장 유력한 원인 1~2가지와 간단한 해결 방향을 알려 주세요.',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · 버그 수정 전문가',
          role: '정확한 수정 코드',
          superpower: '최소 변경으로 안전하게 고치는 완성 코드 작성',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '진단 내용을 바탕으로 PC와 모바일 모두에서 정상 동작하는 최소 변경 수정 코드와 교체 위치를 명확히 작성해 주세요.',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 안전 검토자',
          role: '검증 및 재발 방지',
          superpower: '부작용을 확인하고 30초 확인법과 예방 팁 제공',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '수정 코드에 부작용이 없는지 점검하고 최종 실행 순서, 30초 확인법, 재발 방지 팁 1가지를 정리해 주세요.',
        },
      ],
    },
    polish_ui: {
      title: '디자인과 모바일 화면 다듬기',
      summary:
        'Gemini Pro가 레이아웃 문제를 짚어주고, Claude Pro가 세련된 반응형 UI를 만들며, ChatGPT Plus가 사용성을 다듬습니다.',
      defaultBrief:
        '기능은 잘 되는데 첫 화면이 복잡해 보이고 모바일에서 버튼 누르기가 불편해요. 깔끔하게 다듬어 주세요.',
      exampleBriefs: [
        '첫 화면을 더 깔끔하고 세련되게 만들고 모바일 최적화하기',
        '여백, 색상, 글자 크기를 보기 편하게 개선하기',
        '처음 쓰는 사람도 바로 이해하는 단순한 메뉴로 바꾸기',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · 디자인 디렉터',
          role: '레이아웃·시각 진단',
          superpower: '복잡한 배치, 대비 부족, 모바일 깨짐 포인트를 정확히 진단',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            '초보자를 위해 여백, 타이포그래피, 색상 균형, 모바일 편의성 면에서 가장 효과가 큰 개선 방향을 정리해 주세요.',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · UI 장인',
          role: '반응형 디자인 코드',
          superpower: '디자인 개선안을 깔끔한 PC·모바일 코드로 구현',
          handoffPolicy: 'previous_output',
          systemPrompt:
            '위 디자인 개선안을 반영하여 PC와 모바일 모두 보기 좋고 누르기 편한 깔끔한 UI 코드를 작성해 주세요.',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · 사용자 경험 점검',
          role: '문구와 직관성 다듬기',
          superpower: '일반 사용자 시선에서 버튼과 안내 문구를 직관적으로 개선',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            '처음 방문한 사용자 입장에서 버튼 문구와 화면 흐름을 더 쉽게 다듬고 최종 결과물을 정리해 주세요.',
        },
      ],
    },
  },
  es: {
    build_from_scratch: {
      title: 'Crear una App o Web desde Cero',
      summary:
        'Gemini Pro arma el plan general, ChatGPT Plus diseña pantallas y botones, y Claude Pro escribe el código listo para usar.',
      defaultBrief:
        'Quiero crear una web personal para controlar gastos y hábitos que se vea bien en móvil y computadora, sin configuraciones complicadas.',
      exampleBriefs: [
        'Crear un gestor personal de gastos cómodo en el teléfono',
        'Crear una web de tarjetas de estudio con repaso diario',
        'Crear un portafolio personal con galería y formulario de contacto',
      ],
      steps: [
        {
          id: 'easy-build-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Planificador General',
          role: 'Idea y Plano General',
          superpower: 'Convierte tu idea en un plan claro y sin jerga técnica',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'Estás ayudando a una persona sin experiencia en programación a crear una app o web. Evita tecnicismos y crea un plan v1 claro: objetivo, 3-5 pantallas clave, enfoque más simple y qué dejar para después.',
        },
        {
          id: 'easy-build-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Diseñador de Producto',
          role: 'Pantallas y Flujo',
          superpower: 'Define botones claros, textos y una lista de verificación sencilla',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Basándote en el plan anterior, describe cada pantalla en lenguaje sencillo: distribución, botones exactos, datos de ejemplo y lista de comprobación para que la siguiente IA programe todo bien a la primera.',
        },
        {
          id: 'easy-build-claude',
          providerId: 'claude',
          name: 'Claude Pro · Desarrollador Principal',
          role: 'Código Completo y Guía',
          superpower: 'Escribe código limpio y adaptable a móvil más guía en 3 pasos',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Siguiendo los dos pasos anteriores, escribe código limpio, completo y adaptable a móvil y escritorio para un principiante. Termina con una guía de 3 pasos en lenguaje simple para probarlo.',
        },
      ],
    },
    add_feature: {
      title: 'Agregar una Nueva Función sin Romper Nada',
      summary:
        'Gemini Pro planea la integración segura, Claude Pro escribe el código y ChatGPT Plus crea tu lista de pruebas.',
      defaultBrief:
        'Agrega un botón de modo oscuro y otro para exportar a CSV en mi sitio actual sin dañar el diseño.',
      exampleBriefs: [
        'Agregar barra de búsqueda y filtros por categoría',
        'Agregar cambio de tema claro/oscuro que recuerde mi elección',
        'Agregar botón para exportar mis datos a CSV/Excel',
      ],
      steps: [
        {
          id: 'easy-feat-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Plan de Integración',
          role: 'Cambio Seguro',
          superpower: 'Planea cómo sumar la función sin afectar lo que ya sirve',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'Explica en lenguaje sencillo cómo añadir esta función a un proyecto existente sin romper lo anterior y con el menor cambio posible.',
        },
        {
          id: 'easy-feat-claude',
          providerId: 'claude',
          name: 'Claude Pro · Constructor de Funciones',
          role: 'Código Listo para Copiar',
          superpower: 'Entrega cambios claros y fáciles de ubicar',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Escribe el código limpio y completo para añadir la función siguiendo el plan anterior, indicando con claridad dónde va cada bloque.',
        },
        {
          id: 'easy-feat-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Verificador de Calidad',
          role: 'Lista de Pruebas en 5 Pasos',
          superpower: 'Detecta olvidos y te da una guía simple para comprobar todo',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Revisa posibles fallos en móvil, estados vacíos o guardado, y entrega un resumen final con una lista de pruebas de 5 pasos fácil de seguir.',
        },
      ],
    },
    fix_bug: {
      title: 'Arreglar un Error o Fallo',
      summary:
        'ChatGPT Plus explica el error en palabras simples, Claude Pro crea el arreglo exacto y Gemini Pro verifica que sea seguro.',
      defaultBrief:
        'En el móvil el menú se corta por la izquierda y el botón de guardar no hace nada cuando lo toco.',
      exampleBriefs: [
        'Mi botón no responde cuando lo toco en el teléfono',
        'La página quedó en blanco después de un cambio',
        'Los datos guardados desaparecen al recargar la página',
      ],
      steps: [
        {
          id: 'easy-bug-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Traductor de Errores',
          role: 'Diagnóstico Sencillo',
          superpower: 'Explica errores confusos en lenguaje claro y directo',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'Explica en lenguaje tranquilo y sencillo qué está fallando, cuáles son las 1-2 causas más probables y la ruta más simple para corregirlo.',
        },
        {
          id: 'easy-bug-claude',
          providerId: 'claude',
          name: 'Claude Pro · Especialista en Correcciones',
          role: 'Arreglo Exacto',
          superpower: 'Genera el cambio mínimo y más seguro listo para reemplazar',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Con base en el diagnóstico, escribe el código de corrección exacto y mínimo asegurando que funcione en móvil y computadora.',
        },
        {
          id: 'easy-bug-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Revisor de Seguridad',
          role: 'Verificación y Prevención',
          superpower: 'Confirma que no haya efectos secundarios y cómo validarlo',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Revisa si la corrección tiene efectos secundarios y entrega pasos finales, cómo verificar en 30 segundos que quedó resuelto y un consejo para evitarlo.',
        },
      ],
    },
    polish_ui: {
      title: 'Mejorar Diseño y Vista Móvil',
      summary:
        'Gemini Pro detecta problemas visuales, Claude Pro pule el diseño adaptable y ChatGPT Plus mejora textos y claridad.',
      defaultBrief:
        'Mi web funciona bien, pero la portada se ve cargada y difícil de tocar en móvil. Ayúdame a dejarla limpia y moderna.',
      exampleBriefs: [
        'Hacer mi portada más limpia, moderna y cómoda en móvil',
        'Mejorar colores, espacios y legibilidad de botones',
        'Simplificar el menú para que cualquiera entienda cómo usarlo',
      ],
      steps: [
        {
          id: 'easy-ui-gemini',
          providerId: 'gemini',
          name: 'Gemini Pro · Director Visual',
          role: 'Auditoría de Diseño',
          superpower: 'Identifica desorden, bajo contraste y fallos en móvil',
          handoffPolicy: 'shared_context_only',
          systemPrompt:
            'Como diseñador UI senior ayudando a un principiante, señala las mejoras de mayor impacto en espacios, jerarquía tipográfica, color y adaptación móvil.',
        },
        {
          id: 'easy-ui-claude',
          providerId: 'claude',
          name: 'Claude Pro · Artesano UI',
          role: 'Código Visual Pulido',
          superpower: 'Convierte las mejoras en una interfaz limpia y adaptable',
          handoffPolicy: 'previous_output',
          systemPrompt:
            'Aplica las mejoras anteriores en código UI limpio y adaptable para escritorio y móvil, con buen contraste y botones cómodos.',
        },
        {
          id: 'easy-ui-chatgpt',
          providerId: 'chatgpt',
          name: 'ChatGPT Plus · Probador de Claridad',
          role: 'Textos y Facilidad de Uso',
          superpower: 'Afina botones y títulos para que todo se entienda al instante',
          handoffPolicy: 'full_trace',
          isJudge: true,
          systemPrompt:
            'Revisa el resultado desde el punto de vista de un usuario nuevo, mejora claridad de textos y botones y entrega la versión final lista.',
        },
      ],
    },
  },
};

export function getEasyWorkflows(locale: LocaleCode): EasyWorkflowDefinition[] {
  const dict = WORKFLOW_COPY[locale] ?? WORKFLOW_COPY.en;
  const order: EasyWorkflowId[] = [
    'build_from_scratch',
    'add_feature',
    'fix_bug',
    'polish_ui',
  ];
  return order.map((id) => {
    const wf = dict[id];
    return {
      id,
      title: wf.title,
      summary: wf.summary,
      defaultBrief: wf.defaultBrief,
      exampleBriefs: wf.exampleBriefs,
      roles: wf.steps.map((s, idx) => ({
        providerId: s.providerId,
        stageOrder: idx + 1,
        title: s.role,
        superpower: s.superpower,
      })),
    };
  });
}

export function buildEasyPreset(
  workflowId: EasyWorkflowId,
  locale: LocaleCode,
  plans: SubscribedPlan[]
): HarnessPreset {
  const dict = WORKFLOW_COPY[locale] ?? WORKFLOW_COPY.en;
  const wf = dict[workflowId] ?? dict.build_from_scratch;
  const planById = new Map(plans.map((p) => [p.id, p]));

  return {
    id: `easy-${workflowId}`,
    name: wf.title,
    summary: wf.summary,
    topology: 'sequential',
    maxRounds: 1,
    defaultPrompt: wf.defaultBrief,
    agents: wf.steps.map((step) => {
      const plan = planById.get(step.providerId);
      return {
        id: step.id,
        name: step.name,
        role: step.role,
        providerId: step.providerId,
        modelId: plan?.defaultModel ?? step.providerId,
        systemPrompt: step.systemPrompt,
        handoffPolicy: step.handoffPolicy,
        thinkingDepth: 'medium',
        enabled: true,
        isJudge: Boolean(step.isJudge),
      };
    }),
  };
}

export type QuotaPaceLevel = 'comfortable' | 'moderate' | 'near_limit';

export interface PlanPaceItem {
  providerId: ProviderId;
  name: string;
  planLabel: string;
  subscribed: boolean;
  used: number;
  limit: number;
  remaining: number;
  windowHours: number;
  usedPercent: number;
  level: QuotaPaceLevel;
  webAppUrl: string;
}

export interface SubscriptionPaceSummary {
  items: PlanPaceItem[];
  recommendedProviderId: ProviderId;
  tightestProviderId: ProviderId | null;
  anyNearLimit: boolean;
}

export function computeSubscriptionPace(
  plans: SubscribedPlan[],
  usageCounts: SubscriptionUsageMap
): SubscriptionPaceSummary {
  const corePlans = EASY_CORE_PROVIDERS.map((id) => plans.find((p) => p.id === id)).filter(
    (p): p is SubscribedPlan => Boolean(p)
  );

  const items: PlanPaceItem[] = corePlans.map((plan) => {
    const limit = Math.max(1, plan.windowMessageLimit);
    const used = Math.max(0, Math.floor(usageCounts[plan.id] ?? 0));
    const remaining = Math.max(0, limit - used);
    const usedPercent = Math.min(100, Math.round((used / limit) * 100));
    const level: QuotaPaceLevel =
      usedPercent >= 75 ? 'near_limit' : usedPercent >= 45 ? 'moderate' : 'comfortable';

    return {
      providerId: plan.id,
      name: plan.name,
      planLabel: plan.planLabel,
      subscribed: plan.subscribed,
      used,
      limit,
      remaining,
      windowHours: plan.windowHours,
      usedPercent,
      level,
      webAppUrl: plan.webAppUrl,
    };
  });

  // Recommend the subscribed plan with the highest remaining headroom (tie-break by remaining messages)
  const candidates = items.filter((i) => i.subscribed);
  const pool = candidates.length > 0 ? candidates : items;
  const sortedByHeadroom = [...pool].sort((a, b) => {
    if (a.usedPercent !== b.usedPercent) return a.usedPercent - b.usedPercent;
    return b.remaining - a.remaining;
  });

  const sortedByTightness = [...pool].sort((a, b) => {
    if (a.usedPercent !== b.usedPercent) return b.usedPercent - a.usedPercent;
    return a.remaining - b.remaining;
  });

  const anyNearLimit = pool.some((item) => item.level === 'near_limit');

  return {
    items,
    recommendedProviderId: sortedByHeadroom[0]?.providerId ?? 'gemini',
    tightestProviderId: sortedByTightness[0]?.providerId ?? null,
    anyNearLimit,
  };
}

export function incrementUsageCount(
  current: SubscriptionUsageMap,
  providerId: ProviderId,
  delta: number
): SubscriptionUsageMap {
  const prev = current[providerId] ?? 0;
  const next = Math.max(0, prev + delta);
  return {
    ...current,
    [providerId]: next,
  };
}
