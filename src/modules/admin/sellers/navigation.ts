import { BadgeCheck, BarChart3, Building2, ClipboardCheck, Coins, HandCoins, LayoutDashboard, Package, ShieldAlert, Store, UsersRound, Wallet } from 'lucide-react';
export const sellerNavigation=[
 {label:'Overview',slug:'sellers/overview',icon:LayoutDashboard,implemented:true},
 {label:'All Sellers',slug:'sellers/list',icon:UsersRound,implemented:true},
 {label:'Seller Applications',slug:'sellers/applications',icon:ClipboardCheck,implemented:true},
 {label:'KYC & Verification',slug:'sellers/verification',icon:BadgeCheck,implemented:true},
 {label:'Store Management',slug:'sellers/stores',icon:Store,implemented:true},
 {label:'Seller Products',slug:'sellers/products',icon:Package,implemented:true},
 {label:'Seller Inventory',slug:'sellers/inventory',icon:Building2,implemented:true},
 {label:'Commission Management',slug:'sellers/commissions',icon:Coins,implemented:true},
 {label:'Earnings & Settlements',slug:'sellers/settlements',icon:HandCoins,implemented:true},
 {label:'Seller Performance',slug:'sellers/performance',icon:BarChart3,implemented:true},
 {label:'Disputes & Violations',slug:'sellers/disputes',icon:ShieldAlert,implemented:true},
 {label:'Reports & Analytics',slug:'sellers/reports',icon:BarChart3,implemented:true},
 {label:'Seller Settings',slug:'sellers/settings',icon:Wallet,implemented:true},
] as const;
