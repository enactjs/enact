import {configureActions} from '@enact/storybook-utils/addons/actions';
import {getBooleanType, getGlobals, getObjectType} from '@enact/storybook-utils/addons/controls';

import Environment from '../src/Environment';

const tvViewports = {
	tvHD: {name: 'TV 720p (HD)', type: 'desktop', styles: {width: '1280px', height: '720px'}},
	tvFHD: {name: 'TV 1080p (FHD)', type: 'desktop', styles: {width: '1920px', height: '1080px'}},
	tvUHD: {name: 'TV 2160p (UHD / 4K)', type: 'desktop', styles: {width: '3840px', height: '2160px'}},
	portraitFHD: {name: 'Portrait 1080p (FHD)', type: 'mobile', styles: {width: '1080px', height: '1920px'}},
	portraitUHD: {name: 'Portrait 2160p (UHD / 4K)', type: 'mobile', styles: {width: '2160px', height: '3840px'}}
};

// NOTE: Locales taken from strawman. Might need to add more in the future.
const locales = {
	'local':                                                             '',
	'en-US - US English':                                                'en-US',
	'ko-KR - Korean':                                                    'ko-KR',
	'es-ES - Spanish, with alternate weekends':                          'es-ES',
	'am-ET - Amharic, 5 meridiems':                                      'am-ET',
	'th-TH - Thai, with tall characters':                                'th-TH',
	'ar-SA - Arabic, RTL and standard font':                             'ar-SA',
	'ur-PK - Urdu, RTL and custom Urdu font':                            'ur-PK',
	'zh-Hans-HK - Simplified Chinese, custom Hans font':                 'zh-Hans-HK',
	'zh-Hant-HK - Traditional Chinese, custom Hant font':                'zh-Hant-HK',
	'vi-VN - Vietnamese, Special non-latin font handling':               'vi-VN',
	'ta-IN - Tamil, custom Indian font':                                 'ta-IN',
	'ja-JP - Japanese, custom Japanese font':                            'ja-JP',
	'en-JP - English, custom Japanese font':                             'en-JP',
	'si-LK - Sinhala, external font family with different line metrics': 'si-LK'
};

const backgrounds = {
	'Default (Based on Skin)': 'default',
	'Strawberries (Red)':      '#bb3352 url("http://picsum.photos/1280/720?image=1080") no-repeat center/cover',
	'Tunnel (Green)':          '#4e6a40 url("http://picsum.photos/1280/720?image=1063") no-repeat center/cover',
	'Mountains (Blue)':        '#5985a8 url("http://picsum.photos/1280/720?image=930") no-repeat center/cover',
	'Misty River':             '#71736d url("http://picsum.photos/1280/720?image=1044") no-repeat center/cover',
	'Turbulant Tides':         '#547460 url("http://picsum.photos/1280/720?image=1053") no-repeat center/cover',
	'Space Station':           '#7c4590 url("http://picsum.photos/1280/720?image=967") no-repeat center/cover',
	'Warm Pup':                '#5d6542 url("http://picsum.photos/1280/720?image=1025") no-repeat center/cover',
	'Random':                  '#555 url("http://picsum.photos/1280/720") no-repeat center/cover'
};

configureActions();

export const parameters = {
	viewport: {
		options: {
			...tvViewports
		}
	}
};

const {globalTypes, initialGlobals} = getGlobals({
	'locale': getObjectType('locale', 'en-US', locales),
	'background': getObjectType('background', 'default', backgrounds),
	'debug aria': getBooleanType('debug aria'),
	'debug layout': getBooleanType('debug layout'),
	'debug spotlight': getBooleanType('debug spotlight')
});

export {globalTypes, initialGlobals};

export const decorators = [Environment];
