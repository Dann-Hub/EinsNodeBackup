// "use client";
//
// import React, { useState, useEffect } from 'react';
// import { toast } from 'sonner';
// import { Search, User, X, AlertCircle, Loader2, CheckCircle2 } from 'lucide-react';
// import { motion } from 'framer-motion';
// import {DuesConfig, Member} from "@/app/dashboard/views/admin-tabs/PaymentTab";
//
// interface AddPaymentModalProps {
//     onClose: () => void;
//     onRefresh: () => void;
// }
//
// export default function AddPaymentModal({ onClose, onRefresh }: AddPaymentModalProps) {
//     const [step, setStep] = useState<number>(1);
//     const [loading, setLoading] = useState<boolean>(false);
//     const [identifier, setIdentifier] = useState<string>('');
//     const [foundMember, setFoundMember] = useState<Member | null>(null);
//     const [billConfigs, setBillConfigs] = useState<DuesConfig[]>([]);
//     const [selectedConfig, setSelectedConfig] = useState<DuesConfig | null>(null);
//
//     const [form, setForm] = useState({
//         amount: '',
//         paymentType: '',
//         paymentMethod: 'CASH',
//         paymentChannel: 'OFFLINE',
//         transactionReference: '',
//     });
//
//     useEffect(() => {
//         fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/dues-config`, { credentials: 'include' })
//             .then(res => res.json())
//             .then((data: DuesConfig[]) => setBillConfigs(data))
//             .catch(() => toast.error("Billing sync failed"));
//     }, []);
//
//     const handleLookup = async () => {
//         setLoading(true);
//         try {
//             const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/members/${identifier}`, { credentials: 'include' });
//             if (!res.ok) throw new Error();
//             const data: Member = await res.json();
//             setFoundMember(data);
//             setStep(2);
//         } catch {
//             toast.error("Member not found");
//         } finally {
//             setLoading(false);
//         }
//     };
//
//     const handleConfigChange = (itemName: string) => {
//         const config = billConfigs.find(c => c.itemName === itemName);
//         if (config) {
//             setSelectedConfig(config);
//             setForm(prev => ({ ...prev, paymentType: config.itemName, amount: config.amount.toString() }));
//         }
//     };
//
//     const handleSubmit = async (e: React.FormEvent) => {
//         e.preventDefault();
//         setLoading(true);
//         try {
//             const res = await fetch(`${process.env.NEXT_PUBLIC_BACKEND_API_URL}/payments`, {
//                 method: 'POST',
//                 headers: { 'Content-Type': 'application/json' },
//                 body: JSON.stringify({ ...form, memberIdentifier: identifier, amount: Number(form.amount) }),
//                 credentials: 'include'
//             });
//             if (!res.ok) throw new Error();
//             toast.success("Payment recorded");
//             onRefresh();
//             onClose();
//         } catch {
//             toast.error("Submission failed");
//         } finally {
//             setLoading(false);
//         }
//     };
//
//     return (
//         <motion.div
//             initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
//             className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-md p-4"
//         >
//             <motion.div
//                 initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }}
//                 className="bg-white w-full max-w-xl rounded-[2.5rem] shadow-2xl overflow-hidden"
//             >
//                 {/* Modal Header */}
//                 <div className="flex justify-between items-center p-8 border-b border-slate-100">
//                     <div>
//                         <h2 className="text-2xl font-black text-slate-900 tracking-tight">Record Payment</h2>
//                         <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">Step {step} of 2 • Financial Auth</p>
//                     </div>
//                     <button onClick={onClose} className="p-3 hover:bg-slate-100 text-slate-400 rounded-2xl transition-colors"><X size={20}/></button>
//                 </div>
//
//                 <div className="p-8">
//                     {step === 1 ? (
//                         <div className="space-y-6">
//                             <div className="bg-indigo-50/50 border border-indigo-100 p-5 rounded-[1.5rem] flex gap-4">
//                                 <div className="h-10 w-10 bg-white rounded-xl flex items-center justify-center text-indigo-600 shadow-sm shrink-0">
//                                     <AlertCircle size={20} />
//                                 </div>
//                                 <p className="text-xs font-bold text-indigo-700 leading-relaxed">
//                                     Verify student identity using their Index Number or Reference Number before proceeding to billing.
//                                 </p>
//                             </div>
//
//                             <div className="space-y-2">
//                                 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Student Identifier</label>
//                                 <div className="relative">
//                                     <Search className="absolute left-4 top-4 text-slate-300" size={20} />
//                                     <input
//                                         autoFocus
//                                         className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 rounded-2xl outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 transition-all font-bold text-sm"
//                                         placeholder="UA1234567..."
//                                         value={identifier}
//                                         onChange={(e) => setIdentifier(e.target.value.toUpperCase())}
//                                         onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
//                                     />
//                                 </div>
//                             </div>
//
//                             <button
//                                 onClick={handleLookup}
//                                 disabled={loading || !identifier}
//                                 className="w-full bg-slate-900 text-white py-5 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-indigo-600 transition-all disabled:opacity-30 disabled:hover:bg-slate-900"
//                             >
//                                 {loading ? <Loader2 className="animate-spin" /> : "Verify Identity"}
//                             </button>
//                         </div>
//                     ) : (
//                         <form onSubmit={handleSubmit} className="space-y-6">
//                             {/* Member Card */}
//                             <div className="bg-indigo-600 p-6 rounded-[2rem] text-white shadow-xl shadow-indigo-100 flex items-center justify-between">
//                                 <div className="flex items-center gap-4">
//                                     <div className="h-12 w-12 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/20">
//                                         <User size={24} />
//                                     </div>
//                                     <div>
//                                         <p className="text-[10px] font-black uppercase tracking-widest opacity-60">Verified Payer</p>
//                                         <h4 className="font-black text-lg">{foundMember?.firstName} {foundMember?.otherNames} {foundMember?.lastName}</h4>
//                                         <p className="text-[10px] font-bold opacity-80 uppercase">{foundMember?.programme} • Lvl {foundMember?.level}</p>
//                                     </div>
//                                 </div>
//                                 <button type="button" onClick={() => setStep(1)} className="text-[10px] font-black uppercase tracking-widest bg-white/10 px-3 py-2 rounded-xl hover:bg-white/20">Edit</button>
//                             </div>
//
//                             <div className="grid grid-cols-2 gap-4">
//                                 <div className="space-y-2">
//                                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Select Bill Type</label>
//                                     <select
//                                         required
//                                         className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-sm outline-none focus:border-indigo-500"
//                                         value={form.paymentType}
//                                         onChange={e => handleConfigChange(e.target.value)}
//                                     >
//                                         <option value="">Choose Bill...</option>
//                                         {billConfigs.map(config => (
//                                             <option key={config.id} value={config.itemName}>
//                                                 {config.itemName} ({config.year})
//                                             </option>
//                                         ))}
//                                     </select>
//                                 </div>
//                                 <div className="space-y-2">
//                                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Expected Amount</label>
//                                     <div className="relative">
//                                         <span className="absolute left-4 top-4 text-[10px] font-black text-slate-400">GHS</span>
//                                         <input
//                                             readOnly
//                                             className="w-full pl-12 pr-4 py-4 bg-indigo-50 border border-indigo-100 rounded-2xl font-black text-sm text-indigo-600 outline-none"
//                                             value={selectedConfig ? Number(selectedConfig.amount).toFixed(2) : '0.00'}
//                                         />
//                                     </div>
//                                 </div>
//                             </div>
//
//                             <div className="grid grid-cols-2 gap-4">
//                                 <div className="space-y-2">
//                                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Actual Amount Paid</label>
//                                     <input
//                                         required
//                                         type="number" step="0.01"
//                                         className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-black text-sm outline-none focus:border-emerald-500"
//                                         value={form.amount}
//                                         onChange={e => setForm({...form, amount: e.target.value})}
//                                     />
//                                 </div>
//                                 <div className="space-y-2">
//                                     <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Payment Method</label>
//                                     <select
//                                         className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-sm outline-none"
//                                         value={form.paymentMethod}
//                                         onChange={e => setForm({...form, paymentMethod: e.target.value})}
//                                     >
//                                         <option value="CASH">Cash</option>
//                                         <option value="MOMO">Mobile Money</option>
//                                         <option value="BANK">Bank Transfer</option>
//                                     </select>
//                                 </div>
//                             </div>
//
//                             <div className="space-y-2">
//                                 <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Transaction Ref (Optional)</label>
//                                 <input
//                                     className="w-full p-4 bg-slate-50 border border-slate-200 rounded-2xl font-bold text-sm outline-none"
//                                     placeholder="MoMo Transaction ID or Slip No."
//                                     value={form.transactionReference}
//                                     onChange={e => setForm({...form, transactionReference: e.target.value})}
//                                 />
//                             </div>
//
//                             <button
//                                 type="submit"
//                                 disabled={loading}
//                                 className="w-full bg-emerald-600 text-white py-5 rounded-[1.5rem] font-black text-xs uppercase tracking-widest flex items-center justify-center gap-3 hover:bg-emerald-700 shadow-xl shadow-emerald-100 transition-all active:scale-95"
//                             >
//                                 {loading ? <Loader2 className="animate-spin" /> : <><CheckCircle2 size={18}/> Authorize Transaction</>}
//                             </button>
//                         </form>
//                     )}
//                 </div>
//             </motion.div>
//         </motion.div>
//     );
// }