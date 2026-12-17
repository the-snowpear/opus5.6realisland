/**
 * 观景点：界面导览、自动巡游与截图工具共用。position / target 为世界坐标（米）。
 * time 为此景最宜的时辰，从导览前往时随之切换；mark 为 false 者不在山间标注地名（如望向天空的机位）。
 */
export const VIEWPOINTS = [
  { id: 'hero', name: '沧溟天玦', note: '玦者，绝也。太初玉环坠海，覆石成山，一角崩裂而碎玉不坠。', position: [-230, 190, 1020], target: [0, 215, 0], fov: 35 },
  { id: 'gate', name: '海门', note: '潮水在礁岩上凿出的门洞。自此望去，天玦垂练恰好悬在门中。', position: [-153, 9, 632], target: [-121, 40.6, 509], fov: 52 },
  { id: 'harbor', name: '断舟渡', note: '登岛者先断来时之舟，以示不归。', position: [-52, 24, 492], target: [0, 22, 396], fov: 45 },
  { id: 'gatehouse', name: '问尘门', note: '三券石台上的山门。守门人只问一句：尘缘可尽？', position: [-30, 50, 384], target: [2, 50, 316], fov: 48 },
  { id: 'stairs', name: '千仞阶', note: '石阶依脊而上，一阶一念。', position: [34, 92, 318], target: [-6, 92, 196], fov: 48 },
  { id: 'bridge', name: '渡尘桥', note: '天生石梁横跨深涧，桥南为尘，桥北为道。', position: [-46, 124, 190], target: [6, 124, 60], fov: 50 },
  { id: 'palace', name: '归真殿', note: '下方、中八角、上圆，合天地之数；殿顶悬一枚玉玦，与天上石环遥应。', position: [-62, 152, 108], target: [2, 158, -44], fov: 48 },
  { id: 'court', name: '天玦广场', note: '广场中央嵌着一枚玉色圆玦，缺口所指，即是断口所在。', position: [26, 133.5, 45], target: [-6, 152, -44], fov: 58 },
  { id: 'cliffs', name: '悬壁寮', note: '弟子的居所钉在崖上，推门便是云海。', position: [-104, 112, 168], target: [-40, 108, 72], fov: 45 },
  { id: 'library', name: '万卷浮图', note: '九层宝塔收尽海内遗书，越高处的卷册越无字。', position: [-150, 262, 232], target: [-228, 262, 152], fov: 50 },
  { id: 'bell', name: '听松钟楼', note: '一声钟起，群鹤自峰林间散开。', position: [100, 215, 190], target: [214, 206, 142], fov: 30 },
  { id: 'observatory', name: '观星台', note: '悬山之巅的浑天仪自行运转，从未停歇。', position: [-306, 392, 240], target: [-354, 376, 178], fov: 50 },
  { id: 'alchemy', name: '丹霞炉', note: '炉火千年不熄，将半边天烧成丹色。', position: [318, 336, 222], target: [358, 322, 158], fov: 50 },
  { id: 'sword', name: '剑冢', note: '祖师断尘之剑，以及随他留下的万剑。', position: [222, 452, -206], target: [270, 446, -256], fov: 50 },
  { id: 'crane', name: '鹤台', note: '唯有鹤与云到得了的地方。', position: [-200, 482, -226], target: [-236, 466, -270], fov: 50 },
  { id: 'gap', name: '玦口', note: '四时补玦：晨以云，昼以虹，暮以霞，夜以千灯。', position: [-60, 330, 560], target: [150, 420, -110], fov: 45 },
  { id: 'galaxy', name: '星河垂玦', note: '夜半银河自玦顶垂落，与天玦垂练相接，疑是银河落九天。', position: [-230, 190, 1020], target: [-80, 520, -60], fov: 42, time: 'night', mark: false },
  { id: 'garland', name: '千灯补玦', note: '入夜，断口的玉髓点亮天灯。灯随灵气飘过缺口，以灯为线，串起碎玉。', position: [150, 440, 190], target: [85, 422, -105], fov: 38, time: 'night', mark: false },
  { id: 'bay', name: '万灯湾', note: '入夜放灯：河灯随潮出海，天灯穿环飞向月亮，都是寄往尘世的书信。', position: [-20, 40, 700], target: [0, 8, 520], fov: 55, time: 'night' },
  { id: 'ringtip', name: '缺月台', note: '石环崩断之处，玉髓裸露如月。', position: [78, 520, 60], target: [30, 470, -88], fov: 50 },
  { id: 'canyon', name: '峰林深处', note: '千峰竞立，云从脚下过。', position: [-420, 230, 330], target: [-220, 190, 60], fov: 45 },
];
