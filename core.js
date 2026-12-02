/**
 * 这温差受得了吗 · 温度变化适应评估核心引擎
 * 
 * 基于人体热平衡与生理适应原理
 * 参考标准：ISO 7730 (Thermal comfort), ISO 8996 (Metabolic rate)
 */

// ========== 常量定义 ==========

// 服装热阻（clo单位）
const CLOTHING_CLO = {
  nude: 0,
  lightSummer: 0.5,      // 短袖+短裤
  typical: 1.0,          // 长袖衬衫+长裤
  business: 1.5,         // 西装
  heavyWinter: 2.5,      // 毛衣+羽绒服
  arctic: 3.5            // 极寒装备
};

// 代谢率（met单位，1 met = 58.15 W/m²）
const METABOLIC_RATE = {
  sedentary: 1.0,        // 静坐
  light: 1.6,            // 轻度活动（慢走）
  moderate: 2.5,         // 中等活动（快走）
  vigorous: 4.0,         // 剧烈活动（跑步）
  heavy: 6.0             // 重体力劳动
};

// 常见衣物热阻增量（clo）
const CLOTHING_ITEMS = {
  tshirt: 0.09,
  longSleeve: 0.25,
  thinSweater: 0.36,
  thickSweater: 0.48,
  lightJacket: 0.35,
  winterCoat: 0.60,
  downJacket: 0.80,
  thermalUnderwear: 0.20,
  scarf: 0.05,
  hat: 0.05,
  gloves: 0.05
};

// ========== 核心计算函数 ==========

/**
 * 计算温度变化特征
 * @param {number} currentTemp - 当前温度（°C）
 * @param {number} futureTemp - 未来温度（°C）
 * @param {number} hours - 变化时间（小时）
 * @returns {Object} 温度变化特征
 */
function calculateTempSwing(currentTemp, futureTemp, hours) {
  const deltaT = futureTemp - currentTemp;
  const absDeltaT = Math.abs(deltaT);
  const rate = hours > 0 ? absDeltaT / hours : 0;
  
  // 变化类型
  const type = deltaT > 0 ? 'warming' : (deltaT < 0 ? 'cooling' : 'stable');
  
  // 变化幅度评级
  let magnitude;
  if (absDeltaT < 5) magnitude = 'minimal';
  else if (absDeltaT < 10) magnitude = 'mild';
  else if (absDeltaT < 15) magnitude = 'moderate';
  else if (absDeltaT < 20) magnitude = 'severe';
  else magnitude = 'extreme';
  
  // 变化速率评级
  let rateLevel;
  if (rate < 0.5) rateLevel = 'slow';
  else if (rate < 1.0) rateLevel = 'moderate';
  else if (rate < 2.0) rateLevel = 'fast';
  else rateLevel = 'rapid';
  
  return {
    deltaT,
    absDeltaT,
    rate,
    type,
    magnitude,
    rateLevel,
    currentTemp,
    futureTemp,
    hours
  };
}

/**
 * 评估温度变化风险
 * @param {Object} swing - 温度变化特征
 * @param {number} activity - 活动强度（met）
 * @param {number} clothing - 当前着装（clo）
 * @returns {Object} 风险评估
 */
function assessRisk(swing, activity, clothing) {
  const { deltaT, absDeltaT, rate, futureTemp, type } = swing;
  
  let riskType = null;
  let riskLevel = 'low';
  let vulnerableTime = 0; // 高风险时段（小时）
  
  if (type === 'cooling') {
    // 冷应激风险
    riskType = 'cold_stress';
    
    // 风险因素：终点温度低、变化快、着装不足
    let riskScore = 0;
    
    if (futureTemp < 0) riskScore += 3;
    else if (futureTemp < 10) riskScore += 2;
    else if (futureTemp < 15) riskScore += 1;
    
    if (rate > 2.0) riskScore += 3;
    else if (rate > 1.0) riskScore += 2;
    else if (rate > 0.5) riskScore += 1;
    
    // 着装不足（需要的clo vs 实际clo）
    const requiredClo = estimateRequiredClo(futureTemp, activity);
    if (clothing < requiredClo - 1.0) riskScore += 2;
    else if (clothing < requiredClo - 0.5) riskScore += 1;
    
    if (riskScore >= 6) riskLevel = 'high';
    else if (riskScore >= 3) riskLevel = 'moderate';
    else riskLevel = 'low';
    
    vulnerableTime = Math.min(swing.hours, 4); // 前4小时最危险
    
  } else if (type === 'warming') {
    // 热应激风险
    riskType = 'heat_stress';
    
    let riskScore = 0;
    
    if (futureTemp > 35) riskScore += 3;
    else if (futureTemp > 30) riskScore += 2;
    else if (futureTemp > 28) riskScore += 1;
    
    if (rate > 2.0) riskScore += 3;
    else if (rate > 1.0) riskScore += 2;
    else if (rate > 0.5) riskScore += 1;
    
    // 着装过厚
    const maxClo = estimateMaxClo(futureTemp);
    if (clothing > maxClo + 0.5) riskScore += 2;
    else if (clothing > maxClo + 0.3) riskScore += 1;
    
    if (riskScore >= 6) riskLevel = 'high';
    else if (riskScore >= 3) riskLevel = 'moderate';
    else riskLevel = 'low';
    
    vulnerableTime = Math.min(swing.hours + 2, 6); // 升温后持续一段时间
  }
  
  // 易感人群提示
  const vulnerableGroups = [];
  if (riskLevel !== 'low') {
    vulnerableGroups.push('老年人', '儿童', '心血管疾病患者');
    if (riskType === 'cold_stress') {
      vulnerableGroups.push('低体重人群');
    } else {
      vulnerableGroups.push('高血压患者', '户外工作者');
    }
  }
  
  return {
    riskType,
    riskLevel,
    vulnerableTime,
    vulnerableGroups,
    riskDescription: describeRisk(riskType, riskLevel, swing)
  };
}

/**
 * 估算所需服装热阻（clo）
 */
function estimateRequiredClo(temp, activity) {
  // 简化模型：基于温度和代谢率估算舒适所需clo
  // 热平衡简化：产热（代谢） = 散热（服装+对流+辐射）
  
  const baseTemp = 22; // 舒适基准温度
  const tempDiff = baseTemp - temp;
  
  // 代谢率越高，需要的保温越少
  const metabolicFactor = 1.0 / Math.sqrt(activity);
  
  let clo = 1.0 + (tempDiff * 0.08 * metabolicFactor);
  
  return Math.max(0, Math.min(clo, 4.0));
}

/**
 * 估算最大合适服装热阻（高温时）
 */
function estimateMaxClo(temp) {
  if (temp > 30) return 0.3;
  if (temp > 25) return 0.5;
  if (temp > 20) return 1.0;
  return 2.0;
}

/**
 * 生成服装调整建议
 */
function recommendClothing(currentClo, swing, activity) {
  const { futureTemp, type } = swing;
  const targetClo = estimateRequiredClo(futureTemp, activity);
  const deltaClo = targetClo - currentClo;
  
  let recommendation = {
    currentClo,
    targetClo,
    deltaClo,
    action: null,
    layers: [],
    specificItems: []
  };
  
  if (Math.abs(deltaClo) < 0.2) {
    recommendation.action = 'maintain';
    recommendation.layers.push('当前着装基本合适');
  } else if (deltaClo > 0) {
    // 需要增加
    recommendation.action = 'add';
    let remaining = deltaClo;
    
    if (remaining > 0.7) {
      recommendation.layers.push('羽绒服或厚外套');
      recommendation.specificItems.push({ item: '羽绒服', clo: 0.80 });
      remaining -= 0.80;
    } else if (remaining > 0.5) {
      recommendation.layers.push('冬季外套');
      recommendation.specificItems.push({ item: '冬季外套', clo: 0.60 });
      remaining -= 0.60;
    }
    
    if (remaining > 0.3) {
      recommendation.layers.push('毛衣');
      recommendation.specificItems.push({ item: '厚毛衣', clo: 0.48 });
      remaining -= 0.48;
    }
    
    if (remaining > 0.15) {
      recommendation.layers.push('保暖内衣');
      recommendation.specificItems.push({ item: '保暖内衣', clo: 0.20 });
      remaining -= 0.20;
    }
    
    if (futureTemp < 5) {
      recommendation.layers.push('围巾、帽子、手套');
      recommendation.specificItems.push(
        { item: '围巾', clo: 0.05 },
        { item: '帽子', clo: 0.05 },
        { item: '手套', clo: 0.05 }
      );
    }
    
  } else {
    // 需要减少
    recommendation.action = 'remove';
    let toRemove = -deltaClo;
    
    if (toRemove > 0.7) {
      recommendation.layers.push('脱掉外套');
      recommendation.specificItems.push({ item: '外套', clo: -0.60 });
    } else if (toRemove > 0.4) {
      recommendation.layers.push('脱掉毛衣或换薄外套');
      recommendation.specificItems.push({ item: '毛衣', clo: -0.48 });
    } else if (toRemove > 0.2) {
      recommendation.layers.push('换短袖或脱一层');
      recommendation.specificItems.push({ item: '长袖衬衫', clo: -0.25 });
    }
  }
  
  return recommendation;
}

/**
 * 计算身体适应时间线
 */
function calculateAdaptation(swing) {
  const { absDeltaT, rate, type } = swing;
  
  // 急性调节时间（生理快速响应：血管舒缩、寒战、出汗）
  let acuteHours = 2.0;
  if (rate > 1.5) acuteHours = 3.0;
  if (rate > 2.5) acuteHours = 4.0;
  
  // 完全适应时间（激素、代谢、行为调整）
  let fullDays = 7;
  if (absDeltaT < 5) fullDays = 1;
  else if (absDeltaT < 10) fullDays = 3;
  else if (absDeltaT < 15) fullDays = 5;
  else if (absDeltaT < 20) fullDays = 7;
  else fullDays = 14;
  
  // 里程碑
  const milestones = [
    {
      time: `${acuteHours.toFixed(1)} 小时`,
      stage: '急性调节',
      description: '循环系统响应、体温调节机制启动'
    },
    {
      time: '1 天',
      stage: '初步适应',
      description: '激素水平调整、行为改变'
    }
  ];
  
  if (fullDays >= 3) {
    milestones.push({
      time: '3 天',
      stage: '适应进行中',
      description: '代谢率调整、热调节效率提升'
    });
  }
  
  if (fullDays >= 7) {
    milestones.push({
      time: `${fullDays} 天`,
      stage: '完全适应',
      description: '细胞、组织层面的长期适应完成'
    });
  }
  
  return {
    acuteHours,
    fullDays,
    milestones
  };
}

/**
 * 生成活动建议
 */
function recommendActivity(swing, risk, activity) {
  const recommendations = [];
  
  if (risk.riskLevel === 'high') {
    if (risk.riskType === 'cold_stress') {
      recommendations.push(`前 ${risk.vulnerableTime} 小时减少户外暴露`);
      recommendations.push('避免剧烈运动导致大量出汗（湿衣服散热快）');
      recommendations.push('保持轻度活动促进血液循环');
    } else {
      recommendations.push(`前 ${risk.vulnerableTime} 小时避免高强度活动`);
      recommendations.push('减少阳光直射下的户外时间');
      recommendations.push('活动强度降至平时的60-70%');
    }
  } else if (risk.riskLevel === 'moderate') {
    if (risk.riskType === 'cold_stress') {
      recommendations.push('外出前做热身活动');
      recommendations.push('保持身体干燥');
    } else {
      recommendations.push('避开正午高温时段');
      recommendations.push('运动时多休息');
    }
  } else {
    recommendations.push('正常活动即可');
    recommendations.push('注意身体信号，不适时及时调整');
  }
  
  return recommendations;
}

/**
 * 生成营养/水分建议
 */
function recommendNutrition(swing, risk) {
  const recommendations = [];
  
  if (risk.riskType === 'cold_stress') {
    recommendations.push('适量增加热量摄入（温热饮食）');
    recommendations.push('保持正常饮水（不要因为不渴就不喝水）');
    if (risk.riskLevel !== 'low') {
      recommendations.push('避免空腹长时间户外');
    }
  } else if (risk.riskType === 'heat_stress') {
    recommendations.push('显著增加饮水量（比平时多50-100%）');
    recommendations.push('少量多次补水，不要等口渴再喝');
    recommendations.push('补充电解质（淡盐水或运动饮料）');
    if (risk.riskLevel === 'high') {
      recommendations.push('避免冰水（温水更利于吸收）');
    }
  } else {
    recommendations.push('保持正常饮食和饮水');
  }
  
  return recommendations;
}

/**
 * 风险描述
 */
function describeRisk(riskType, riskLevel, swing) {
  const { absDeltaT, rate, futureTemp } = swing;
  
  if (riskType === 'cold_stress') {
    if (riskLevel === 'high') {
      return `温度骤降${absDeltaT.toFixed(1)}°C至${futureTemp.toFixed(1)}°C，变化快，存在较高冷应激风险`;
    } else if (riskLevel === 'moderate') {
      return `温度下降${absDeltaT.toFixed(1)}°C，注意保暖，有一定冷应激风险`;
    } else {
      return `温度变化温和，冷应激风险较低`;
    }
  } else if (riskType === 'heat_stress') {
    if (riskLevel === 'high') {
      return `温度急升${absDeltaT.toFixed(1)}°C至${futureTemp.toFixed(1)}°C，存在较高热应激风险`;
    } else if (riskLevel === 'moderate') {
      return `温度上升${absDeltaT.toFixed(1)}°C，注意防暑降温，有一定热应激风险`;
    } else {
      return `温度变化温和，热应激风险较低`;
    }
  }
  
  return '温度变化平稳';
}

/**
 * 生成完整健康报告（体检报告式）
 */
function generateHealthReport(inputs) {
  const {
    currentTemp,
    futureTemp,
    hours,
    activity,
    clothing
  } = inputs;
  
  // 1. 温度变化分析
  const swing = calculateTempSwing(currentTemp, futureTemp, hours);
  
  // 2. 风险评估
  const risk = assessRisk(swing, activity, clothing);
  
  // 3. 服装建议
  const clothingRec = recommendClothing(clothing, swing, activity);
  
  // 4. 适应时间线
  const adaptation = calculateAdaptation(swing);
  
  // 5. 活动建议
  const activityRec = recommendActivity(swing, risk, activity);
  
  // 6. 营养/水分建议
  const nutritionRec = recommendNutrition(swing, risk);
  
  return {
    // 诊断
    diagnosis: {
      tempChange: `${swing.type === 'cooling' ? '降温' : '升温'} ${swing.absDeltaT.toFixed(1)}°C`,
      magnitude: swing.magnitude,
      rate: `${swing.rate.toFixed(2)} °C/小时`,
      rateLevel: swing.rateLevel,
      summary: `${swing.currentTemp}°C → ${swing.futureTemp}°C（${swing.hours}小时内）`
    },
    
    // 风险评估
    risk: {
      type: risk.riskType,
      level: risk.riskLevel,
      description: risk.riskDescription,
      vulnerableTime: risk.vulnerableTime,
      vulnerableGroups: risk.vulnerableGroups
    },
    
    // 处方
    prescription: {
      clothing: {
        action: clothingRec.action,
        currentClo: clothingRec.currentClo,
        targetClo: clothingRec.targetClo,
        deltaClo: clothingRec.deltaClo,
        layers: clothingRec.layers,
        details: clothingRec.specificItems
      },
      activity: activityRec,
      nutrition: nutritionRec
    },
    
    // 预后
    prognosis: {
      acuteHours: adaptation.acuteHours,
      fullDays: adaptation.fullDays,
      milestones: adaptation.milestones
    },
    
    // 原始数据
    raw: {
      swing,
      risk,
      clothingRec,
      adaptation
    }
  };
}

/**
 * 预设场景
 */
const PRESET_SCENARIOS = {
  unseasonableWarmth: {
    name: '12月反常回暖后寒潮',
    description: '初冬罕见回暖，专家预警寒潮将至',
    inputs: {
      currentTemp: 18,
      futureTemp: 2,
      hours: 12,
      activity: METABOLIC_RATE.light,
      clothing: 1.0
    }
  },
  
  summerHeatWave: {
    name: '夏季热浪来袭',
    description: '气温从舒适快速升至酷暑',
    inputs: {
      currentTemp: 25,
      futureTemp: 38,
      hours: 6,
      activity: METABOLIC_RATE.moderate,
      clothing: 0.5
    }
  },
  
  winterCommute: {
    name: '冬季办公室到户外通勤',
    description: '温暖室内到寒冷室外的瞬间转换',
    inputs: {
      currentTemp: 22,
      futureTemp: -5,
      hours: 0.5,
      activity: METABOLIC_RATE.light,
      clothing: 1.5
    }
  },
  
  springTransition: {
    name: '春季昼夜温差',
    description: '早春白天暖和夜晚寒冷',
    inputs: {
      currentTemp: 20,
      futureTemp: 8,
      hours: 8,
      activity: METABOLIC_RATE.sedentary,
      clothing: 1.0
    }
  },
  
  travelClimate: {
    name: '旅行跨气候带',
    description: '从温带到亚热带的气候适应',
    inputs: {
      currentTemp: 10,
      futureTemp: 28,
      hours: 24,
      activity: METABOLIC_RATE.moderate,
      clothing: 2.0
    }
  }
};

/**
 * 分析预设场景
 */
function analyzeScenario(scenarioKey) {
  const scenario = PRESET_SCENARIOS[scenarioKey];
  if (!scenario) return null;
  
  const report = generateHealthReport(scenario.inputs);
  
  return {
    name: scenario.name,
    description: scenario.description,
    inputs: scenario.inputs,
    report
  };
}

// ========== 导出 ==========

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    calculateTempSwing,
    assessRisk,
    recommendClothing,
    calculateAdaptation,
    generateHealthReport,
    analyzeScenario,
    PRESET_SCENARIOS,
    CLOTHING_CLO,
    METABOLIC_RATE
  };
}

// 浏览器环境全局导出
if (typeof window !== 'undefined') {
  window.TempSwingCore = {
    calculateTempSwing,
    assessRisk,
    recommendClothing,
    calculateAdaptation,
    generateHealthReport,
    analyzeScenario,
    PRESET_SCENARIOS,
    CLOTHING_CLO,
    METABOLIC_RATE
  };
}
