import type { Metadata } from 'next'
import './globals.css'
export const metadata:Metadata={title:'JEETrack • Syllabus tracker',description:'Track your JEE syllabus topic by topic across Physics, Chemistry and Maths for Class 11 and Class 12.',icons:{icon:'/favicon.svg'}}
export default function Layout({children}:{children:React.ReactNode}){
  return <html lang="en"><body>{children}</body></html>
}
