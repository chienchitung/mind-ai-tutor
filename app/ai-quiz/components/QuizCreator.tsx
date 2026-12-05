'use client';

import React, { useRef } from "react";
import { Sparkles, Loader2, Lightbulb, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";

// QuizCreator component
interface QuizCreatorProps {
  inputContent: string;
  setInputContent: React.Dispatch<React.SetStateAction<string>>;
  questionType: string;
  setQuestionType: React.Dispatch<React.SetStateAction<string>>;
  numQuestions: string;
  setNumQuestions: React.Dispatch<React.SetStateAction<string>>;
  additionalInstructions: string;
  setAdditionalInstructions: React.Dispatch<React.SetStateAction<string>>;
  outputLanguage: string;
  setOutputLanguage: React.Dispatch<React.SetStateAction<string>>;
  level: string;
  setLevel: React.Dispatch<React.SetStateAction<string>>;
  isGenerating: boolean;
  onGenerateQuiz: (files: File[]) => void; // Modified to accept files
  selectedFiles: File[]; // New prop
  setSelectedFiles: React.Dispatch<React.SetStateAction<File[]>>; // New prop
}

export const QuizCreator: React.FC<QuizCreatorProps> = ({
  inputContent,
  setInputContent,
  questionType,
  setQuestionType,
  numQuestions,
  setNumQuestions,
  additionalInstructions,
  setAdditionalInstructions,
  outputLanguage,
  setOutputLanguage,
  level,
  setLevel,
  isGenerating,
  onGenerateQuiz,
  selectedFiles, // New prop
  setSelectedFiles // New prop
}) => {
  const { language } = useLanguage();
  const { t } = useTranslation(language);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setSelectedFiles(prevFiles => [...prevFiles, ...Array.from(event.target.files || [])]);
    }
  };

  const handleRemoveFile = (fileName: string) => {
    setSelectedFiles(prevFiles => prevFiles.filter(file => file.name !== fileName));
  };
  
  return (
    <div className="mx-auto max-w-3xl">
      <Card className="border-border/80 p-5 shadow-none sm:p-8">
        <div className="mb-7 flex items-center gap-4 border-b border-border/70 pb-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Wand2 size={22} />
          </div>
          <div>
            <h2 className="text-lg font-semibold">{t('enter_quiz_topic')}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t('create_custom_quizzes')}</p>
          </div>
        </div>

        <div className="space-y-6">
          <div className="w-full">
            <Label className="text-sm font-medium mb-2 block text-gray-700">{t('enter_quiz_topic')}</Label>
            <Textarea 
              value={inputContent}
              onChange={(e) => setInputContent(e.target.value)}
              placeholder={t('quiz_topic_placeholder')}
              rows={4}
              className="w-full resize-none border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300 rounded-lg"
            />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <Label className="text-sm font-medium mb-2 block text-gray-700">{t('question_type')}</Label>
              <Select value={questionType} onValueChange={setQuestionType}>
                <SelectTrigger className="border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300">
                  <SelectValue placeholder={t('multiple_choice')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="multiple-choice">{t('multiple_choice')}</SelectItem>
                  <SelectItem value="true-false">{t('true_false')}</SelectItem>
                  <SelectItem value="short-answer">{t('short_answer')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label className="text-sm font-medium mb-2 block text-gray-700">{t('number_of_questions')}</Label>
              <Select value={numQuestions} onValueChange={setNumQuestions}>
                <SelectTrigger className="border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300">
                  <SelectValue placeholder="10" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="5">5</SelectItem>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="15">15</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          <div className="w-full">
            <Label className="text-sm font-medium mb-2 block text-gray-700">{t('additional_instructions')}</Label>
            <Textarea 
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder={t('additional_instructions_placeholder')}
              rows={3}
              className="w-full border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300 rounded-lg"
            />
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <Label className="text-sm font-medium mb-2 block text-gray-700">{t('difficulty_level')}</Label>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger className="border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300">
                  <SelectValue placeholder={t('quiz_select_level')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="beginner">{t('beginner')}</SelectItem>
                  <SelectItem value="intermediate">{t('intermediate')}</SelectItem>
                  <SelectItem value="advanced">{t('advanced')}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div>
              <Label className="text-sm font-medium mb-2 block text-gray-700">{t('output_language')}</Label>
              <Select value={outputLanguage} onValueChange={setOutputLanguage}>
                <SelectTrigger className="border-indigo-100 focus:border-indigo-300 focus:ring-1 focus:ring-indigo-300">
                  <SelectValue placeholder="English" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="English">English</SelectItem>
                  <SelectItem value="繁體中文">繁體中文</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          
          {/* File Upload Section */}
          <div className="w-full">
            <Label className="text-sm font-medium mb-2 block text-gray-700">{t('upload_files_label')}</Label>
            <div 
              className="relative border border-dashed border-slate-200 rounded-lg p-8 transition-all duration-300 ease-in-out hover:border-[#1e40af] group bg-slate-50/50 hover:bg-white"
              style={{ 
                borderWidth: '2px',
                boxShadow: '0 0 0 0 rgba(30, 64, 175, 0)',
              }}
              onMouseEnter={(e) => {
                const target = e.currentTarget;
                target.style.boxShadow = '0 0 0 4px rgba(30, 64, 175, 0.1)';
              }}
              onMouseLeave={(e) => {
                const target = e.currentTarget;
                target.style.boxShadow = '0 0 0 0 rgba(30, 64, 175, 0)';
              }}
            >
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                multiple
                accept="image/*,.doc,.docx,.pdf,.txt"
                aria-label={t('upload_files_label')}
              />
              <div className="flex flex-col items-center justify-center gap-4">
                <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center group-hover:bg-blue-50 transition-colors duration-300">
                  <svg 
                    xmlns="http://www.w3.org/2000/svg" 
                    className="w-6 h-6 text-slate-400 group-hover:text-[#1e40af] transition-all duration-300 transform group-hover:scale-110" 
                    viewBox="0 0 24 24" 
                    fill="none" 
                    stroke="currentColor"
                  >
                    <path 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                      strokeWidth={2} 
                      d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" 
                    />
                  </svg>
                </div>
                <div className="text-center space-y-2">
                  <p className="text-base text-slate-600 group-hover:text-[#1e40af] transition-colors duration-300">
                    {t('upload_files_or_drag_and_drop')}
                  </p>
                  <p className="text-sm text-slate-500">
                    {t('accepted_file_types')}
                  </p>
                </div>
              </div>
            </div>
            {selectedFiles.length > 0 && (
              <div className="mt-4 space-y-3">
                <p className="text-sm font-medium text-slate-700">{t('selected_files')}:</p>
                <div className="space-y-2">
                  {selectedFiles.map((file) => (
                    <div 
                      key={file.name} 
                      className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-colors duration-200"
                    >
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 rounded-full bg-blue-50 flex items-center justify-center">
                          <svg className="w-4 h-4 text-[#1e40af]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <span className="text-sm text-slate-600">{file.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFile(file.name)}
                        className="text-slate-400 hover:text-red-500 transition-colors duration-200"
                        aria-label={`${t('delete')}: ${file.name}`}
                      >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          
          <Button
            className="w-full py-6 text-lg bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white rounded-xl shadow-md shadow-indigo-200 transition-all duration-300 transform hover:translate-y-[-2px]"
            onClick={() => onGenerateQuiz(selectedFiles)} // Pass selectedFiles to handler
            disabled={isGenerating || !inputContent.trim()}
          >
            {isGenerating ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                {t('generating_quiz')}
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-5 w-5" />
                {t('generate_quiz')}
              </>
            )}
          </Button>
          
          <div className="flex items-center justify-center gap-2 p-3 bg-indigo-50 rounded-lg mt-4">
            <Lightbulb size={16} className="text-amber-500" />
            <p className="text-xs text-gray-600">
              {t('powered_by_gemini')}
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
};
