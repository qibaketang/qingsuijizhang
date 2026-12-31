import React from 'react'
import {mount} from './WindowShell'
import {ReviewSheet} from './ReviewSheet'
import {DuplicateCheck} from './DuplicateCheck'
import {rowsFor} from './domain'
import {useDB} from './platform'
import {BillList,Card,Dock,Empty,Page,Route} from './ui'
import {Home,Calendar,Me} from './Dashboard'
import {Stats,ExpandedChart} from './Stats'
import {Assets,AccountDetail,AccountEditor,Claims,ClaimEditor,Debts,DebtEditor,Holdings,HoldingEditor} from './Assets'
import {BillDetails,Budget,Edit,Photos,SearchBills} from './Bills'
import {BookEditor,Books,CategoriesPage,CategoryEditor,Plans,RuleEditor,Rules,TagsPage,WishEditor,Wishes} from './Manage'
import {AutoPage,AppSources,Preferences,InboxPage,Lab,Setup,Smart} from './Automation'
import {Backup,CloudPage,ImportExport} from './Data'
import {About,PlusPage,Profile,SettingsPage,Split,Tools} from './Settings'
import licenses from '../assets/licenses.txt'
import {ReceiptDiagnosticsPage} from './ReceiptDiagnostics'
import './style.css'
import './components.css'

function Content({route}:{route:Route}){
  const {name,p}=route,db=useDB()
  switch(name){
    case 'edit':return <Edit p={p}/>
    case 'bill':return <BillDetails id={p.id} justAdded={p.justAdded}/>
    case 'search':return <SearchBills p={p}/>
    case 'budget':return <Budget month={p.month}/>
    case 'account':return <AccountDetail id={p.id}/>
    case 'accountEdit':return <AccountEditor p={p}/>
    case 'claims':return <Claims/>
    case 'claimEdit':return <ClaimEditor id={p.id}/>
    case 'debts':return <Debts/>
    case 'debtEdit':return <DebtEditor p={p}/>
    case 'holding':return <Holdings kind={p.kind}/>
    case 'holdingEdit':return <HoldingEditor p={p}/>
    case 'chart':return <ExpandedChart p={p}/>
    case 'profile':return <Profile/>
    case 'plus':return <PlusPage/>
    case 'settings':return <SettingsPage/>
    case 'books':return <Books/>
    case 'bookEdit':return <BookEditor id={p.id}/>
    case 'tags':return <TagsPage/>
    case 'categories':return <CategoriesPage p={p}/>
    case 'categoryEdit':return <CategoryEditor p={p}/>
    case 'rules':return <Rules/>
    case 'fixes':return <Rules fix/>
    case 'ruleEdit':return <RuleEditor p={p}/>
    case 'wishes':return <Wishes/>
    case 'wishEdit':return <WishEditor id={p.id}/>
    case 'plans':return <Plans/>
    case 'planHistory':return <Page title="周期记账记录"><BillList rows={rowsFor(db).filter(r=>r.planId===p.id)}/></Page>
    case 'auto':return <AutoPage/>
    case 'receiptDiagnostics':return <ReceiptDiagnosticsPage/>
    case 'notifications':case 'accessibility':case 'stable':case 'guide':return <Setup name={name}/>
    case 'preferences':return <Preferences/>
    case 'apps':return <AppSources/>
    case 'inbox':return <InboxPage p={p}/>
    case 'duplicateCheck':return <DuplicateCheck/>
    case 'lab':return <Lab detail={p.detail}/>
    case 'trial':return <ReviewSheet proposal={p.proposal} trial/>
    case 'smart':return <Smart p={p}/>
    case 'backup':return <Backup/>
    case 'cloud':return <CloudPage/>
    case 'import':return <ImportExport p={p}/>
    case 'photos':case 'photo':return <Photos id={p.id}/>
    case 'tools':return <Tools/>
    case 'split':return <Split/>
    case 'about':return <About/>
    case 'licenses':return <Page title="开源组件和声明"><Card cls="article"><pre>{licenses}</pre></Card></Page>
    default:return <Page title="青穗记账"><Empty title="找不到这个页面"/></Page>
  }
}

mount((tab,stamp,stack,modal,book)=>{
  const Active={home:Home,calendar:Calendar,assets:Assets,stats:Stats,me:Me}[tab]
  return <>
    <div className="layer" hidden={stack.length>0} aria-hidden={stack.length>0||modal}>
        <Active key={book+stamp+tab}/><Dock active={tab}/>
      </div>
      {stack.map((r,i)=><div className="layer" key={r.key} hidden={i<stack.length-1} aria-hidden={i<stack.length-1||modal}><Content route={r}/></div>)}
  </>
})
