package com.quantera;

import java.util.regex.Pattern;

/** Tells market news from money tips by the headline's wording, whoever published it: predictions, "if you had invested", what an
 *  amount "would pay you", lists of stocks to buy, and saving for retirement. These stay on the News page but don't lead the site or count as a company's news. */
final class Headlines {
    private Headlines() {}

    /** An amount a reader might put in ("$10,000", "$300 a month", "$50K"), not a company's or government's billions. */
    private static final String SUM = "\\$\\d[\\d,.]*k?(?![\\d,.]*\\s*(?:million|billion|trillion|[mbt]\\b))";

    private static final Pattern TIPS = Pattern.compile(String.join("|",
            "\\bpredictions?:|^(?:(?:my|our|\\d+|\\w+) )?(?:(?:bold|top|big) )?(?:\\w+ )?predictions? (?:for|about)\\b",
            "\\bif you(?:'d| had|’d)? (?:invest|invested|bought|put)\\b",
            "\\b(?:invest|investing|invested|putting|put)\\b[^.?!]{0,20}" + SUM + "(?: (?:a|per|each|every) (?:month|week|year)| (?:in|into)\\b)",
            SUM + "(?: \\w+){0,3} in [^.?!]{2,70}\\b(?:would|could|can|will)\\b[^.?!]{0,25}\\b(?:pay|be worth|become|turn|grow|earn|generate|make|give)\\b",
            SUM + " (?:invested|investment|stake|position)\\b|" + SUM + " in [^.?!]{2,60}\\b(?:became|turned into|is now worth|grew (?:in)?to)\\b",
            "\\breasons? to (?:buy|sell|own|avoid|load up)\\b|\\bload(?:ing)? up on\\b|\\bwindow to buy\\b|\\bhow to play [^.?!]{2,40}\\bstocks?\\b|\\b(?:better|best) investments?\\b",
            "\\b(?:would|could|can|will) (?:pay|earn|make) you\\b|\\bturn(?:ed|s|ing)? " + SUM + " into\\b",
            "\\b(?:want|need|looking|how) to (?:earn|make|generate|collect) " + SUM + "|\\bpassive income\\b",
            "\\bstocks? (?:to|you can|i'd|i’d|i'm|i’m|worth) (?:buy|buying|own|hold|watch|sell)\\b|\\bstocks? (?:down|up) [^?!]{0,40}\\bto buy\\b",
            "\\b(?:no-brainer|millionaire-maker|set (?:you|yourself) up for life|hand over fist|retire (?:rich|early|a millionaire)|make you (?:rich|a millionaire))\\b",
            "\\bshould (?:you|investors) buy\\b|\\bbuy (?:and hold|the dip|now|right now|before)\\b|\\b(?:is|are) [^?!]{2,60} (?:a|still a|now a) (?:good |great |better |strong )?(?:buy|stock)\\b[^?!]*\\?|\\btoo late to buy\\b",
            "\\b(?!best buy\\b)(?:best|better|smartest|top) (?:[\\w&-]+ ){0,4}(?:stocks?|etfs?|buy)\\b(?! (?:market|exchange|index))",
            "\\b(?:voo|vti|ivv|schd|qqqm|bnd|roth|ira|hsa|index funds?|nest egg|(?:my|your|his|her|their) (?:portfolio|retirement|savings))\\b|" + SUM + " (?:more )?(?:a|per) month\\b|\\bhow much (?:you|can you|do you|would you)\\b",
            "\\b(?:\\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)(?: [\\w-]+){0,4} (?:stocks|picks|etfs)\\b[^?!]{0,40}\\b(?:buy|own|hold|watch|consider|could|should|love)\\b"),
            Pattern.CASE_INSENSITIVE);

    static boolean tips(String title) { return title != null && TIPS.matcher(title).find(); }

    /** Not about one company's news: money tips, or a round-up of many companies, funds or retirement saving. */
    static boolean notCompanyNews(String title) { return title == null || tips(title) || Tracker.ROUNDUP.matcher(title).find(); }
}
