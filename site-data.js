/**
 * KEJIEXIN Personal Site Data
 * 26 张 5 城旅拍照片（香港、上海、南京、厦门、北京）+ 2 个真实 CS2 集锦视频 + 3 个社媒名片（不含推特）
 * 正文段落统一只保留中文逗号与句号（，。）
 */
window.KE_SITE_DATA = {
  profile: {
    name: 'KEJIEXIN',
    age: 20,
    city: '深圳',
    steamId: '1853062645',
    tagline: '20岁深圳上班族，平时玩点FPS游戏，也是AI兴趣爱好者，喜欢背上相机去旅拍记录生活。',
    aboutText:
      '你好，我是KEJIEXIN，今年20岁，一名在深圳上班的普通人。平时喜欢玩点fps游戏如csgo等，也是一名AI兴趣爱好者，周末和假期就背上相机出去旅游，拍下沿途的光影和烟火气。很高兴你点进我的小站，欢迎拉扯首页的头像玩，也欢迎来约局开黑或留下一句脚印。'
  },

  hobbies: [
    {
      number: '01',
      name: 'FPS 游戏玩家',
      en: 'CS2 · ONLY MIRAGE',
      description: '享受精准瞄准与残局博弈的快感，只玩Mirage一张图。如果你也在找性格好，报点清晰的开黑队友，欢迎加我的Steam一起打。'
    },
    {
      number: '02',
      name: 'AI 兴趣爱好者',
      en: 'AI ENTHUSIAST',
      description: '对人工智能和各种好玩的AI应用充满好奇，平时喜欢探索新模型与创意玩法，把脑海里的奇思妙想变成看得见的趣味体验。'
    },
    {
      number: '03',
      name: '旅游与城市摄影',
      en: 'TRAVEL PHOTOGRAPHY',
      description: '喜欢趁着假期去不同城市走走拍拍，记录香港夜色，上海霓虹，南京梧桐，厦门海风和北京古建。全部26张实拍照片收录在下方作品集里。'
    },
    {
      number: '04',
      name: '深圳 20 岁日常',
      en: 'SHENZHEN LIFE',
      description: '白天认真上班，晚上认真生活。保持对世界的新鲜感，期待通过这个网站认识更多爱玩游戏，爱旅游摄影，也喜欢AI的新朋友。'
    }
  ],

  cities: ['全部', '香港', '上海', '南京', '厦门', '北京'],

  photos: [
    // 香港 (2)
    {
      id: 'hk-peninsula',
      src: './assets/photos/photo_01_hk_peninsula.jpg',
      title: '半岛酒店圣诞灯海',
      city: '香港',
      location: '香港 尖沙咀',
      desc: '金色星芒灯饰点亮古典立面，红色计程车在夜色中划出光轨。'
    },
    {
      id: 'hk-victoria',
      src: './assets/photos/photo_02_hk_victoria.jpg',
      title: '维多利亚港夜色',
      city: '香港',
      location: '香港 维港',
      desc: '摩天楼群倒映在微风吹皱的墨色海面上，璀璨又安静。'
    },

    // 上海 (4)
    {
      id: 'sh-disney',
      src: './assets/photos/photo_10_sh_disney.jpg',
      title: '迪士尼奇幻城堡夜色',
      city: '上海',
      location: '上海 迪士尼',
      desc: '夜幕降临后的粉紫灯光洒满尖塔，整座城堡像童话画卷一样亮起。'
    },
    {
      id: 'sh-lujiazui',
      src: './assets/photos/photo_11_sh_lujiazui.jpg',
      title: '云雾中的陆家嘴三件套',
      city: '上海',
      location: '上海 陆家嘴',
      desc: '高层塔尖隐入低垂的夜雾，蓝白灯光勾勒出摩登天际线。'
    },
    {
      id: 'sh-bund',
      src: './assets/photos/photo_12_sh_bund.jpg',
      title: '外滩经典建筑夜景',
      city: '上海',
      location: '上海 外滩',
      desc: '暖金色灯火照亮百年万国建筑群，微湿路面反射出斑斓车灯。'
    },
    {
      id: 'sh-sihang',
      src: './assets/photos/photo_13_sh_sihang.jpg',
      title: '四行仓库抗战纪念地',
      city: '上海',
      location: '上海 晋元纪念广场',
      desc: '满墙弹痕静静诉说历史，站在广场前让人心生敬意。'
    },

    // 南京 (5)
    {
      id: 'nj-pigeons',
      src: './assets/photos/photo_18_nj_pigeons.jpg',
      title: '音乐台白鸽掠影',
      city: '南京',
      location: '南京 音乐台',
      desc: '漫天白鸽在绿树与石台间振翅飞过，定格轻松自在的旅途瞬间。'
    },
    {
      id: 'nj-wutong-bus',
      src: './assets/photos/photo_17_nj_wutong_bus.jpg',
      title: '陵园路梧桐大道',
      city: '南京',
      location: '南京 钟山风景区',
      desc: '高大法国梧桐在头顶合拢成绿色穹顶，观光车缓缓穿行其间。'
    },
    {
      id: 'nj-wutong-road',
      src: './assets/photos/photo_15_nj_wutong_road.jpg',
      title: '绿意盎然的梧桐林荫',
      city: '南京',
      location: '南京 梧桐大道',
      desc: '笔直柏油路向前延伸，满眼都是清透治愈的盛夏绿意。'
    },
    {
      id: 'nj-old-street',
      src: './assets/photos/photo_16_nj_old_street.jpg',
      title: '晚霞下的南京老街',
      city: '南京',
      location: '南京 老城街角',
      desc: '橘粉色暮云飘过白墙黛瓦，街灯渐次亮起，充满人间烟火气。'
    },
    {
      id: 'nj-librairie',
      src: './assets/photos/photo_14_nj_librairie.jpg',
      title: '先锋书店光影十字',
      city: '南京',
      location: '南京 五台山先锋书店',
      desc: '标志性的蓝色光影墙面与满屋书香，是逛南京不能错过的角落。'
    },

    // 厦门 (3)
    {
      id: 'xm-twintowers',
      src: './assets/photos/photo_20_xm_twintowers.jpg',
      title: '沙坡尾望双子塔',
      city: '厦门',
      location: '厦门 沙坡尾',
      desc: '复古红砖骑楼与现代双子塔同框，晴朗天空下层次分明。'
    },
    {
      id: 'xm-bookstore',
      src: './assets/photos/photo_21_xm_bookstore.jpg',
      title: '海边的不在书店画框',
      city: '厦门',
      location: '厦门 海岸沙滩',
      desc: '木质画框把湛蓝大海与柔软沙滩框进视野，海风轻拂格外惬意。'
    },
    {
      id: 'xm-calendar',
      src: './assets/photos/photo_19_xm_calendar.jpg',
      title: '厦门老日历咖啡角',
      city: '厦门',
      location: '厦门 街头小店',
      desc: '木墙上挂着醒目的厦门日历与卖咖啡布帘，随手一拍就很有氛围。'
    },

    // 北京 (12)
    {
      id: 'bj-corner-tower',
      src: './assets/photos/photo_03_bj_corner_tower.jpg',
      title: '故宫角楼与护城河',
      city: '北京',
      location: '北京 故宫博物院',
      desc: '澄澈蓝天与蓬松白云下，飞檐翘角静静倒映在碧绿护城河里。'
    },
    {
      id: 'bj-taihe-hall',
      src: './assets/photos/photo_26_bj_taihe_hall.jpg',
      title: '晴空下的故宫太和殿',
      city: '北京',
      location: '北京 故宫',
      desc: '金色琉璃瓦在通透蓝天下格外耀眼，宽阔石板广场尽显大气。'
    },
    {
      id: 'bj-temple-front',
      src: './assets/photos/photo_25_bj_temple_front.jpg',
      title: '天坛祈年殿正面仰望',
      city: '北京',
      location: '北京 天坛公园',
      desc: '沿着汉白玉石阶拾级而上，三重蓝色琉璃瓦顶在轻云下显得庄严雅致。'
    },
    {
      id: 'bj-temple-heaven',
      src: './assets/photos/photo_04_bj_temple_heaven.jpg',
      title: '红墙青瓦望祈年殿',
      city: '北京',
      location: '北京 天坛公园',
      desc: '穿过斑驳砖墙与绿意花丛，祈年殿顶在阳光下熠熠生辉。'
    },
    {
      id: 'bj-tiananmen',
      src: './assets/photos/photo_05_bj_tiananmen.jpg',
      title: '晴日下的天安门城楼',
      city: '北京',
      location: '北京 天安门',
      desc: '万里无云的湛蓝天空映衬着红旗，朱墙与盛开的鲜花。'
    },
    {
      id: 'bj-grand-hall',
      src: './assets/photos/photo_06_bj_grand_hall.jpg',
      title: '华灯映照的大厅',
      city: '北京',
      location: '北京 经典建筑',
      desc: '层叠水晶吊灯与山水巨幅画卷，对称构图庄重大气。'
    },
    {
      id: 'bj-universal-globe',
      src: './assets/photos/photo_24_bj_universal_globe.jpg',
      title: '环球影城夜色地球标',
      city: '北京',
      location: '北京 环球影城',
      desc: '灯光与水幕环绕旋转地球雕塑，夜晚的入园仪式感拉满。'
    },
    {
      id: 'bj-hogwarts',
      src: './assets/photos/photo_23_bj_hogwarts.jpg',
      title: '暮色里的霍格沃茨城堡',
      city: '北京',
      location: '北京 环球影城',
      desc: '浅淡晚空下尖塔林立，岩壁城堡仿佛从电影里走了出来。'
    },
    {
      id: 'bj-hogsmeade',
      src: './assets/photos/photo_22_bj_hogsmeade.jpg',
      title: '霍格莫德村拱门',
      city: '北京',
      location: '北京 环球影城',
      desc: '雪顶屋檐与铁艺招牌映在冷色调暮空里，充满奇幻色彩。'
    },
    {
      id: 'griffin-statue',
      src: './assets/photos/photo_07_griffin_statue.jpg',
      title: '霍格沃茨狮鹫雕像',
      city: '北京',
      location: '北京 环球影城',
      desc: '石壁光影勾勒出展开双翼的狮鹫，仿佛下一秒就要旋转开门。'
    },
    {
      id: 'park-dusk',
      src: './assets/photos/photo_08_park_dusk.jpg',
      title: '林荫深处的橘色暮光',
      city: '北京',
      location: '北京 黄昏公园',
      desc: '深色松林夹出一条通向落日的草地小径，风也慢了下来。'
    },
    {
      id: 'park-sunbeams',
      src: './assets/photos/photo_09_park_sunbeams.jpg',
      title: '穿过枝叶的午后暖阳',
      city: '北京',
      location: '北京 林间步道',
      desc: '阳光从高大柏树的缝隙洒下来，石板路与草坪满是温柔的淡金色。'
    }
  ],

  portfolioChapters: [
    {
      number: '01',
      city: '香港',
      category: 'HONG KONG',
      name: '香港夜色与霓虹光影',
      summary: '圣诞街头的半岛酒店灯海与维多利亚港的璀璨海面，记录香港夜晚独有的电影感。',
      col1: ['hk-peninsula'],
      col2: 'hk-victoria'
    },
    {
      number: '02',
      city: '上海',
      category: 'SHANGHAI',
      name: '上海摩登天际与历史印记',
      summary: '从迪士尼童话城堡与云雾陆家嘴，到外滩夜灯和四行仓库，感受魔都的多面气质。',
      col1: ['sh-disney', 'sh-bund'],
      col2: 'sh-lujiazui'
    },
    {
      number: '03',
      city: '南京',
      category: 'NANJING',
      name: '南京梧桐林荫与白鸽老街',
      summary: '陵园路的遮天梧桐，音乐台的飞翔白鸽，先锋书店与晚霞街角，满城都是温柔的诗意。',
      col1: ['nj-wutong-bus', 'nj-old-street'],
      col2: 'nj-pigeons'
    },
    {
      number: '04',
      city: '厦门',
      category: 'XIAMEN',
      name: '厦门海风与惬意慢时光',
      summary: '沙坡尾的双子塔晴空，海边的不在书店画框和街头咖啡角落，把海岛松弛感装进镜头。',
      col1: ['xm-calendar', 'xm-bookstore'],
      col2: 'xm-twintowers'
    },
    {
      number: '05',
      city: '北京',
      category: 'BEIJING',
      name: '北京古建蓝天与奇幻光影',
      summary: '故宫角楼，太和殿，天坛祈年殿，环球影城霍格沃茨和公园日落，每一帧都是难忘回忆。',
      col1: ['bj-corner-tower', 'bj-hogwarts'],
      col2: 'bj-temple-front'
    }
  ],

  // 2 个真实 CS2 集锦视频（已压缩优化至 25MB 以内，支持网页流畅播放）
  gamingVideos: [
    {
      id: 'clip-1',
      title: '集锦一',
      map: 'Mirage',
      summary: 'CS2 实战高光实录，专注 Mirage 点位博弈与精彩击杀瞬间。',
      videoSrc: './assets/videos/clip1_web.mp4'
    },
    {
      id: 'clip-2',
      title: '集锦二',
      map: 'Mirage',
      summary: 'CS2 实战高光实录，记录流畅拉枪与关键回合表现。',
      videoSrc: './assets/videos/clip2_web.mp4'
    }
  ],

  // 3 个常用社媒名片（已去除推特）
  socials: [
    {
      id: 'xiaohongshu',
      platform: '小红书',
      displayName: '饿了么骑手鑫',
      handle: '小红书号 6382603267',
      copyValue: '6382603267',
      badge: '旅拍摄影',
      cardImg: './assets/social/xhs_card.png',
      href: '',
      actionLabel: '放大扫码'
    },
    {
      id: 'douyin',
      platform: '抖音 / TikTok',
      displayName: 'kjxlikebasketbal',
      handle: '抖音号 kjxlikebasketbal',
      copyValue: 'kjxlikebasketbal',
      badge: '日常与游戏',
      cardImg: './assets/social/douyin_card.jpg',
      href: '',
      actionLabel: '放大扫码'
    },
    {
      id: 'instagram',
      platform: 'Instagram',
      displayName: 'STARX1N07',
      handle: '@STARX1N07',
      copyValue: '@STARX1N07',
      badge: 'Photo Gallery',
      cardImg: './assets/social/ig_card.png',
      href: 'https://www.instagram.com/starx1n07/',
      actionLabel: '访问主页'
    }
  ]
};
