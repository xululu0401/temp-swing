/**
 * UI 交互逻辑 · 这温差受得了吗
 */

// 全局变量存储当前报告
let currentReport = null;
let currentInputs = null;

// 页面加载时恢复上次的输入
window.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
});

/**
 * 加载预设场景
 */
function loadPreset(scenarioKey) {
  const scenario = window.TempSwingCore.PRESET_SCENARIOS[scenarioKey];
  if (!scenario) return;
  
  const inputs = scenario.inputs;
  document.getElementById('currentTemp').value = inputs.currentTemp;
  document.getElementById('futureTemp').value = inputs.futureTemp;
  document.getElementById('hours').value = inputs.hours;
  document.getElementById('activity').value = inputs.activity;
  document.getElementById('clothing').value = inputs.clothing;
  
  // 自动分析
  analyze();
}

/**
 * 执行分析
 */
function analyze() {
  // 读取输入
  const inputs = {
    currentTemp: parseFloat(document.getElementById('currentTemp').value),
    futureTemp: parseFloat(document.getElementById('futureTemp').value),
    hours: parseFloat(document.getElementById('hours').value),
    activity: parseFloat(document.getElementById('activity').value),
    clothing: parseFloat(document.getElementById('clothing').value)
  };
  
  // 验证输入
  if (isNaN(inputs.currentTemp) || isNaN(inputs.futureTemp) || isNaN(inputs.hours) || 
      inputs.hours <= 0) {
    alert('请输入有效的参数');
    return;
  }
  
  // 生成报告
  currentReport = window.TempSwingCore.generateHealthReport(inputs);
  currentInputs = inputs;
  
  // 显示报告
  displayReport(currentReport);
  
  // 保存到 localStorage
  saveToStorage(inputs);
  
  // 滚动到报告区
  document.getElementById('report').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * 显示报告
 */
function displayReport(report) {
  // 显示报告容器
  document.getElementById('report').classList.add('show');
  
  // 诊断部分
  const { diagnosis, risk, prescription, prognosis } = report;
  
  document.getElementById('diagnosisSummary').textContent = diagnosis.summary;
  document.getElementById('diagnosisDelta').textContent = diagnosis.tempChange;
  document.getElementById('diagnosisRate').textContent = diagnosis.rate;
  
  const typeText = diagnosis.summary.includes('→') ? 
    (diagnosis.summary.split('→')[0] < diagnosis.summary.split('→')[1].split('°')[0] ? '升温' : '降温') :
    '稳定';
  document.getElementById('diagnosisType').textContent = typeText;
  
  // 风险评估部分
  document.getElementById('riskDescription').innerHTML = 
    `<strong>${risk.description}</strong>`;
  
  const riskLevelMap = {
    'low': { text: '低风险', class: 'risk-low' },
    'moderate': { text: '中等风险', class: 'risk-moderate' },
    'high': { text: '高风险', class: 'risk-high' }
  };
  
  const riskTypeMap = {
    'cold_stress': '冷应激',
    'heat_stress': '热应激'
  };
  
  const riskInfo = riskLevelMap[risk.level] || riskLevelMap['low'];
  const riskTypeText = riskTypeMap[risk.type] || '';
  
  let badges = `<span class="risk-badge ${riskInfo.class}">${riskInfo.text}</span>`;
  if (riskTypeText) {
    badges += `<span class="risk-badge ${riskInfo.class}">${riskTypeText}</span>`;
  }
  if (risk.vulnerableTime > 0) {
    badges += `<span class="risk-badge ${riskInfo.class}">前 ${risk.vulnerableTime} 小时高危</span>`;
  }
  
  document.getElementById('riskBadges').innerHTML = badges;
  
  if (risk.vulnerableGroups && risk.vulnerableGroups.length > 0) {
    document.getElementById('vulnerableGroups').innerHTML = 
      `<strong>易感人群：</strong>${risk.vulnerableGroups.join('、')}`;
  } else {
    document.getElementById('vulnerableGroups').innerHTML = '';
  }
  
  // 处方 - 衣物
  const clothing = prescription.clothing;
  let clothingHTML = '';
  
  if (clothing.action === 'add') {
    clothingHTML += `<div style="color: #2563eb; font-weight: 600; margin-bottom: 8px;">需要增加保暖（+${clothing.deltaClo.toFixed(1)} clo）</div>`;
  } else if (clothing.action === 'remove') {
    clothingHTML += `<div style="color: #dc2626; font-weight: 600; margin-bottom: 8px;">需要减少衣物（${clothing.deltaClo.toFixed(1)} clo）</div>`;
  } else {
    clothingHTML += `<div style="color: #059669; font-weight: 600; margin-bottom: 8px;">当前着装合适</div>`;
  }
  
  if (clothing.layers && clothing.layers.length > 0) {
    clothingHTML += '<ul class="recommendation-list">';
    clothing.layers.forEach(layer => {
      clothingHTML += `<li>${layer}</li>`;
    });
    clothingHTML += '</ul>';
  }
  
  document.getElementById('clothingRec').innerHTML = clothingHTML;
  
  // 处方 - 活动
  let activityHTML = '';
  prescription.activity.forEach(rec => {
    activityHTML += `<li>${rec}</li>`;
  });
  document.getElementById('activityRec').innerHTML = activityHTML;
  
  // 处方 - 营养
  let nutritionHTML = '';
  prescription.nutrition.forEach(rec => {
    nutritionHTML += `<li>${rec}</li>`;
  });
  document.getElementById('nutritionRec').innerHTML = nutritionHTML;
  
  // 预后 - 时间线
  document.getElementById('acuteTime').textContent = ` ${prognosis.acuteHours.toFixed(1)} 小时`;
  document.getElementById('fullTime').textContent = ` ${prognosis.fullDays} 天`;
  
  let timelineHTML = '';
  prognosis.milestones.forEach(milestone => {
    timelineHTML += `
      <div class="timeline-item">
        <div class="timeline-time">${milestone.time}</div>
        <div style="font-weight: 600; margin-bottom: 4px;">${milestone.stage}</div>
        <div class="timeline-desc">${milestone.description}</div>
      </div>
    `;
  });
  document.getElementById('timeline').innerHTML = timelineHTML;
}

/**
 * 导出为 CSV
 */
function exportCSV() {
  if (!currentReport) {
    alert('请先生成报告');
    return;
  }
  
  const { diagnosis, risk, prescription, prognosis } = currentReport;
  
  let csv = '项目,值\n';
  csv += `温度变化,${diagnosis.summary}\n`;
  csv += `变化类型,${diagnosis.tempChange}\n`;
  csv += `变化速率,${diagnosis.rate}\n`;
  csv += `风险类型,${risk.type === 'cold_stress' ? '冷应激' : '热应激'}\n`;
  csv += `风险等级,${risk.level}\n`;
  csv += `风险描述,${risk.description}\n`;
  csv += `衣物建议,${prescription.clothing.layers.join('; ')}\n`;
  csv += `活动建议,${prescription.activity.join('; ')}\n`;
  csv += `营养建议,${prescription.nutrition.join('; ')}\n`;
  csv += `急性调节时间,${prognosis.acuteHours} 小时\n`;
  csv += `完全适应时间,${prognosis.fullDays} 天\n`;
  
  downloadFile(csv, '温度变化评估报告.csv', 'text/csv;charset=utf-8');
}

/**
 * 导出为 Markdown
 */
function exportMarkdown() {
  if (!currentReport) {
    alert('请先生成报告');
    return;
  }
  
  const { diagnosis, risk, prescription, prognosis } = currentReport;
  
  let md = '# 温度变化适应评估报告\n\n';
  
  md += '## 🩺 诊断\n\n';
  md += `- **温度变化**：${diagnosis.summary}\n`;
  md += `- **变化幅度**：${diagnosis.tempChange}\n`;
  md += `- **变化速率**：${diagnosis.rate}\n\n`;
  
  md += '## ⚠️ 风险评估\n\n';
  md += `- **风险类型**：${risk.type === 'cold_stress' ? '冷应激' : '热应激'}\n`;
  md += `- **风险等级**：${risk.level}\n`;
  md += `- **描述**：${risk.description}\n`;
  if (risk.vulnerableGroups && risk.vulnerableGroups.length > 0) {
    md += `- **易感人群**：${risk.vulnerableGroups.join('、')}\n`;
  }
  md += '\n';
  
  md += '## 💊 处方建议\n\n';
  md += '### 衣物调整\n\n';
  prescription.clothing.layers.forEach(layer => {
    md += `- ${layer}\n`;
  });
  md += '\n';
  
  md += '### 活动建议\n\n';
  prescription.activity.forEach(rec => {
    md += `- ${rec}\n`;
  });
  md += '\n';
  
  md += '### 营养/水分\n\n';
  prescription.nutrition.forEach(rec => {
    md += `- ${rec}\n`;
  });
  md += '\n';
  
  md += '## 🕐 预后 · 适应时间线\n\n';
  md += `- **急性调节期**：${prognosis.acuteHours.toFixed(1)} 小时\n`;
  md += `- **完全适应期**：${prognosis.fullDays} 天\n\n`;
  
  prognosis.milestones.forEach(milestone => {
    md += `### ${milestone.time} - ${milestone.stage}\n\n`;
    md += `${milestone.description}\n\n`;
  });
  
  md += '---\n\n';
  md += '*报告生成时间：' + new Date().toLocaleString('zh-CN') + '*\n';
  
  downloadFile(md, '温度变化评估报告.md', 'text/markdown;charset=utf-8');
}

/**
 * 导出为 JSON
 */
function exportJSON() {
  if (!currentReport) {
    alert('请先生成报告');
    return;
  }
  
  const exportData = {
    inputs: currentInputs,
    report: currentReport,
    generatedAt: new Date().toISOString()
  };
  
  const json = JSON.stringify(exportData, null, 2);
  downloadFile(json, '温度变化评估报告.json', 'application/json;charset=utf-8');
}

/**
 * 导出为 PNG（通过 canvas 截图）
 */
function exportPNG() {
  if (!currentReport) {
    alert('请先生成报告');
    return;
  }
  
  // 创建一个用于绘制的 canvas
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  
  // 设置画布大小（适合分享的尺寸）
  canvas.width = 1080;
  canvas.height = 1350;
  
  // 背景渐变
  const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  gradient.addColorStop(0, '#667eea');
  gradient.addColorStop(1, '#764ba2');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // 白色内容区域
  const margin = 40;
  const contentWidth = canvas.width - margin * 2;
  const contentHeight = canvas.height - margin * 2;
  
  ctx.fillStyle = 'white';
  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = 20;
  ctx.fillRect(margin, margin, contentWidth, contentHeight);
  ctx.shadowBlur = 0;
  
  // 标题
  ctx.fillStyle = '#667eea';
  ctx.font = 'bold 48px -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('这温差受得了吗', canvas.width / 2, margin + 70);
  
  ctx.font = '24px -apple-system, sans-serif';
  ctx.fillStyle = '#888';
  ctx.fillText('温度变化适应评估', canvas.width / 2, margin + 110);
  
  // 分隔线
  ctx.strokeStyle = '#e0e0e0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin + 60, margin + 140);
  ctx.lineTo(canvas.width - margin - 60, margin + 140);
  ctx.stroke();
  
  const { diagnosis, risk, prescription } = currentReport;
  
  let y = margin + 200;
  const leftMargin = margin + 60;
  const lineHeight = 50;
  
  // 诊断
  ctx.font = 'bold 32px -apple-system, sans-serif';
  ctx.fillStyle = '#333';
  ctx.textAlign = 'left';
  ctx.fillText('🩺 诊断', leftMargin, y);
  y += lineHeight + 10;
  
  ctx.font = '28px -apple-system, sans-serif';
  ctx.fillStyle = '#667eea';
  ctx.fillText(diagnosis.summary, leftMargin, y);
  y += lineHeight;
  
  ctx.font = '24px -apple-system, sans-serif';
  ctx.fillStyle = '#666';
  ctx.fillText(`变化速率：${diagnosis.rate}`, leftMargin, y);
  y += lineHeight + 30;
  
  // 风险评估
  ctx.font = 'bold 32px -apple-system, sans-serif';
  ctx.fillStyle = '#333';
  ctx.fillText('⚠️ 风险评估', leftMargin, y);
  y += lineHeight + 10;
  
  const riskLevelText = {
    'low': '低风险',
    'moderate': '中等风险',
    'high': '高风险'
  }[risk.level] || '未知';
  
  const riskColor = {
    'low': '#059669',
    'moderate': '#d97706',
    'high': '#dc2626'
  }[risk.level] || '#666';
  
  ctx.font = '28px -apple-system, sans-serif';
  ctx.fillStyle = riskColor;
  ctx.fillText(`${riskLevelText} · ${risk.description}`, leftMargin, y);
  y += lineHeight + 30;
  
  // 处方建议
  ctx.font = 'bold 32px -apple-system, sans-serif';
  ctx.fillStyle = '#333';
  ctx.fillText('💊 处方建议', leftMargin, y);
  y += lineHeight + 10;
  
  ctx.font = '24px -apple-system, sans-serif';
  ctx.fillStyle = '#666';
  
  // 衣物建议（最多显示3条）
  const clothingText = prescription.clothing.layers.slice(0, 3);
  clothingText.forEach(text => {
    if (y + lineHeight > canvas.height - margin - 100) return; // 防止溢出
    ctx.fillText(`✓ ${text}`, leftMargin, y);
    y += lineHeight;
  });
  
  y += 20;
  
  // 活动建议（最多显示2条）
  const activityText = prescription.activity.slice(0, 2);
  activityText.forEach(text => {
    if (y + lineHeight > canvas.height - margin - 100) return;
    // 文本可能过长，需要截断
    const maxWidth = contentWidth - 120;
    let displayText = text;
    if (ctx.measureText(displayText).width > maxWidth) {
      while (ctx.measureText(displayText + '...').width > maxWidth && displayText.length > 0) {
        displayText = displayText.slice(0, -1);
      }
      displayText += '...';
    }
    ctx.fillText(`✓ ${displayText}`, leftMargin, y);
    y += lineHeight;
  });
  
  // 底部说明
  y = canvas.height - margin - 50;
  ctx.font = '20px -apple-system, sans-serif';
  ctx.fillStyle = '#aaa';
  ctx.textAlign = 'center';
  ctx.fillText('生成时间：' + new Date().toLocaleString('zh-CN'), canvas.width / 2, y);
  
  // 下载
  canvas.toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '温度变化评估报告.png';
    a.click();
    URL.revokeObjectURL(url);
  });
}

/**
 * 下载文件
 */
function downloadFile(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 保存到 localStorage
 */
function saveToStorage(inputs) {
  try {
    localStorage.setItem('tempSwingInputs', JSON.stringify(inputs));
  } catch (e) {
    console.error('保存失败', e);
  }
}

/**
 * 从 localStorage 加载
 */
function loadFromStorage() {
  try {
    const saved = localStorage.getItem('tempSwingInputs');
    if (saved) {
      const inputs = JSON.parse(saved);
      document.getElementById('currentTemp').value = inputs.currentTemp;
      document.getElementById('futureTemp').value = inputs.futureTemp;
      document.getElementById('hours').value = inputs.hours;
      document.getElementById('activity').value = inputs.activity;
      document.getElementById('clothing').value = inputs.clothing;
    }
  } catch (e) {
    console.error('加载失败', e);
  }
}
