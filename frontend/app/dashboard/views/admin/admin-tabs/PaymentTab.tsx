// "use client";
//
// import React, { useState } from 'react';
// import { motion, AnimatePresence } from 'framer-motion';
// import {
//     LayoutDashboard,
//     ClipboardList,
//     PlusCircle,
//     ShieldCheck,
//     ChevronRight
// } from 'lucide-react';
//
// // Import the sub-pages
// import PaymentSummaryPage from "./payment-view/PaymentSummaryPage";
// import PaymentListPage from "./payment-view/PaymentListPage";
// import RecordPaymentPage from "./payment-view/RecordPaymentPage";
// import VerifyReceiptPage from "@/app/verify/VerifyReceiptPage";
//
// type PaymentSubView = 'summary' | 'ledger' | 'record' | 'debt-management';
//
// export default function PaymentTab() {
//     const [activeSubView, setActiveSubView] = useState<PaymentSubView>('summary');
//
//     // Navigation configuration
//     const navItems = [
//         // { id: 'summary', label: 'Financial Insights', icon: <LayoutDashboard size={16}/> },
//         { id: 'record', label: 'Post Transaction', icon: <PlusCircle size={16}/> },
//         // { id: 'ledger', label: 'Payment Ledger', icon: <ClipboardList size={16}/> },
//         // { id: 'verify', label: 'Receipt Trust', icon: <ShieldCheck size={16}/> },
//     ];
//
//     const renderContent = () => {
//         switch (activeSubView) {
//             case 'summary': return <PaymentSummaryPage />;
//             // case 'ledger': return <PaymentListPage />;
//             case 'record': return <RecordPaymentPage />;
//             // case 'verify': return <VerifyReceiptPage />;
//             default: return <PaymentSummaryPage />;
//         }
//     };
//
//     return (
//         <div className="min-h-screen bg-[#F8FAFC]">
//             {/* 1. Sub-Navigation Header */}
//             <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
//                 <div className="max-w-7xl mx-auto px-8">
//                     <div className="flex items-center justify-between h-16">
//                         <div className="flex items-center gap-2">
//                             <span className="text-xs font-black uppercase tracking-widest text-slate-400">Finance</span>
//                             <ChevronRight size={14} className="text-slate-300" />
//                             <span className="text-sm font-bold text-slate-800">
//                                 {navItems.find(n => n.id === activeSubView)?.label}
//                             </span>
//                         </div>
//
//                         <nav className="flex gap-1 bg-slate-100 p-1 rounded-xl">
//                             {navItems.map((item) => (
//                                 <button
//                                     key={item.id}
//                                     onClick={() => setActiveSubView(item.id as PaymentSubView)}
//                                     className={`
//                                         flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest transition-all
//                                         ${activeSubView === item.id
//                                         ? 'bg-white text-indigo-600 shadow-sm'
//                                         : 'text-slate-500 hover:text-slate-700 hover:bg-slate-200/50'}
//                                     `}
//                                 >
//                                     {item.icon}
//                                     <span className="hidden md:inline">{item.label}</span>
//                                 </button>
//                             ))}
//                         </nav>
//                     </div>
//                 </div>
//             </div>
//
//             {/* 2. Content Area */}
//             <main className="max-w-7xl mx-auto py-4">
//                 <AnimatePresence mode="wait">
//                     <motion.div
//                         key={activeSubView}
//                         initial={{ opacity: 0, y: 10 }}
//                         animate={{ opacity: 1, y: 0 }}
//                         exit={{ opacity: 0, y: -10 }}
//                         transition={{ duration: 0.2 }}
//                     >
//                         {renderContent()}
//                     </motion.div>
//                 </AnimatePresence>
//             </main>
//
//             {/* 3. Global Footer Overlay (Optional) */}
//             <div className="fixed bottom-8 right-8 pointer-events-none">
//                 <div className="bg-slate-900 text-white px-4 py-2 rounded-full text-[10px] font-black uppercase tracking-[0.2em] shadow-2xl opacity-20">
//                     Secure Financial Environment
//                 </div>
//             </div>
//         </div>
//     );
// }